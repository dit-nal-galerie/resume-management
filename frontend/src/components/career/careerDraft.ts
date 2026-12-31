import { ApiError, SESSION_UNAUTHORIZED_EVENT } from '../../shared/api/apiRequest';
import {
  CareerFile,
  deleteCareerFile,
  reorderCareerFiles,
  uploadCareerFile,
} from '../../shared/api/queries';
import { recheckSession, sessionGeneration } from '../../shared/auth/sessionChanges';
import { CareerType, CareerValues, saveCareer } from './careerData';

type DraftFile =
  | { key: string; kind: 'existing'; file: CareerFile }
  | { key: string; kind: 'new'; file: File };
type Operation = 'create' | 'update' | 'delete' | 'upload' | 'reorder';
export type CareerDraftJournalEntry = { operation: Operation; fileKey?: string };
export type CareerDraftFailure = {
  operation: Operation;
  outcome: 'rejected' | 'conflict' | 'unknown' | 'session';
  error?: unknown;
};

/** One popup owns one instance. A blocked instance must be discarded and reloaded. */
export class CareerDraft {
  private generation = sessionGeneration();
  private readonly route = window.location.pathname + window.location.search;
  private readonly historyKey = window.history.state?.key;
  private snapshot: CareerFile[];
  private initialOrder: number[];
  private sequence = 0;
  private started = false;
  private running = false;
  private closed = false;
  private fieldsSaved = false;
  private blocked = false;
  private _journal: CareerDraftJournalEntry[] = [];
  private _failure?: CareerDraftFailure;
  private _values: CareerValues;
  private _files: DraftFile[];
  private _id?: number;

  constructor(
    private readonly type: CareerType,
    private readonly identity: number,
    values: CareerValues,
    id?: number,
    files: CareerFile[] = [],
    private readonly sid?: string
  ) {
    if (id === undefined && files.length) throw new Error('New entry cannot have existing files');
    this._id = id;
    this._values = { ...values };
    this.snapshot = files.map((file) => ({ ...file }));
    this.initialOrder = files.map((file) => file.id);
    this._files = files.map((file) => ({
      key: `existing:${file.id}`,
      kind: 'existing',
      file: { ...file },
    }));
  }

  get id() {
    return this._id;
  }
  get values() {
    return { ...this._values };
  }
  get files(): DraftFile[] {
    return this._files.map((item) =>
      item.kind === 'existing' ? { ...item, file: { ...item.file } } : { ...item }
    );
  }
  get journal() {
    return this._journal.map((entry) => ({ ...entry }));
  }
  get failure() {
    return this._failure;
  }
  get isSaving() {
    return this.running;
  }
  get isBlocked() {
    return this.blocked;
  }

  /** Called only after the protected boundary has verified the original session again. */
  revalidated(sid: string) {
    if (!this.running && !this.closed && this.sid && sid === this.sid) {
      this.generation = sessionGeneration();

      return true;
    }

    return false;
  }

  private editable() {
    if (this.started || this.closed || this.generation !== sessionGeneration())
      throw new Error('Draft is not editable');
  }
  setValues(values: CareerValues) {
    this.editable();
    this._values = { ...values };
  }
  add(file: File) {
    this.editable();
    this._files.push({ key: `new:${++this.sequence}`, kind: 'new', file });
  }
  remove(key: string) {
    this.editable();
    this._files = this._files.filter((item) => item.key !== key);
  }
  move(key: string, index: number) {
    this.editable();
    const from = this._files.findIndex((item) => item.key === key);

    if (from < 0 || !Number.isInteger(index) || index < 0 || index >= this._files.length)
      throw new Error('Invalid move');
    const [item] = this._files.splice(from, 1);

    this._files.splice(index, 0, item);
  }
  cancel() {
    if (this.running) throw new Error('Save in progress');
    this.closed = true;
  }

  private async perform<T>(
    operation: Operation,
    fn: () => Promise<T>,
    apply: (result: T) => void,
    fileKey?: string
  ) {
    if (this.generation !== sessionGeneration()) {
      this.blocked = true;
      this._failure = { operation, outcome: 'session' };

      return false;
    }
    try {
      const result = await fn();

      if (this.generation !== sessionGeneration()) {
        this.blocked = true;
        this._failure = { operation, outcome: 'session' };

        return false;
      }
      apply(result);
      this._journal.push({ operation, ...(fileKey ? { fileKey } : {}) });

      return true;
    } catch (error) {
      const status = error instanceof ApiError ? error.status : 0;

      const sessionConflict =
        this.generation === sessionGeneration() &&
        error instanceof ApiError &&
        status === 409 &&
        (error.messageKey === 'backend.error.conflict.sessionChanged' ||
          error.messageKey === 'backend.error.auth.identityChanged');

      if (sessionConflict) {
        window.dispatchEvent(
          new CustomEvent(SESSION_UNAUTHORIZED_EVENT, {
            detail: { route: this.route, historyKey: this.historyKey },
          })
        );
        recheckSession();
      }
      const outcome =
        this.generation !== sessionGeneration()
          ? 'session'
          : status === 409
            ? 'conflict'
            : status >= 400 && status < 500 && ![408, 425, 429].includes(status)
              ? 'rejected'
              : 'unknown';

      this.blocked =
        outcome !== 'rejected' || status === 401 || status === 403 || this._journal.length > 0;
      if (!this.blocked) this.started = false;
      this._failure = { operation, outcome, error };

      return false;
    }
  }

  async save(): Promise<boolean> {
    if (this.closed || this.running || this.blocked) return false;
    this.running = true;
    this.started = true;
    this._failure = undefined;
    try {
      if (!this.fieldsSaved) {
        const operation = this._id === undefined ? 'create' : 'update';

        if (
          !(await this.perform(
            operation,
            () => saveCareer(this.type, this._values, this._id, this.identity, this.sid),
            (entry) => {
              if (
                !entry ||
                !Number.isSafeInteger(entry.id) ||
                entry.id <= 0 ||
                (this._id !== undefined && entry.id !== this._id)
              )
                throw new Error('Invalid entry response');
              this._id = entry.id;
              this.fieldsSaved = true;
            }
          ))
        )
          return false;
      }
      const id = this._id!;
      const retained = new Set(
        this._files.filter((item) => item.kind === 'existing').map((item) => item.file.id)
      );

      for (const file of [...this.snapshot]) {
        if (!retained.has(file.id)) {
          if (
            !(await this.perform(
              'delete',
              () =>
                deleteCareerFile(this.type, id, file.id, this.identity, this.snapshot, this.sid),
              () => {
                this.snapshot = this.snapshot.filter((item) => item.id !== file.id);
                this.initialOrder = this.initialOrder.filter((item) => item !== file.id);
              },
              `existing:${file.id}`
            ))
          )
            return false;
        }
      }
      for (const item of this._files) {
        if (item.kind === 'new') {
          if (
            !(await this.perform(
              'upload',
              () => uploadCareerFile(this.type, id, item.file, this.identity, this.sid),
              (file) => {
                if (
                  !file ||
                  !Number.isSafeInteger(file.id) ||
                  file.id <= 0 ||
                  !Number.isSafeInteger(file.revision) ||
                  file.revision <= 0 ||
                  this.snapshot.some((old) => old.id === file.id)
                )
                  throw new Error('Invalid upload response');
                this.snapshot.push({ ...file });
                this.initialOrder.push(file.id);
                Object.assign(item, { kind: 'existing', file });
              },
              item.key
            ))
          )
            return false;
        }
      }
      const order = this._files.map(
        (item) => (item as Extract<DraftFile, { kind: 'existing' }>).file.id
      );

      if (order.some((fileId, index) => fileId !== this.initialOrder[index])) {
        const ordered = order.map((fileId) => this.snapshot.find((file) => file.id === fileId)!);

        if (
          !(await this.perform(
            'reorder',
            () => reorderCareerFiles(this.type, id, ordered, this.identity, this.sid),
            () => {
              this.snapshot = ordered.map((file, index) => ({
                ...file,
                displayOrder: index,
                revision: file.revision + 1,
              }));
              this.initialOrder = order;
            }
          ))
        )
          return false;
      }
      this.closed = true;

      return true;
    } finally {
      this.running = false;
    }
  }
}
