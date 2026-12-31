import { CareerDraft } from '../careerDraft';
import { saveCareer } from '../careerData';
import {
  deleteCareerFile,
  reorderCareerFiles,
  uploadCareerFile,
} from '../../../shared/api/queries';
import { ApiError } from '../../../shared/api/apiRequest';
import { recheckSession, sessionGeneration } from '../../../shared/auth/sessionChanges';

jest.mock('../careerData', () => ({ saveCareer: jest.fn() }));
jest.mock('../../../shared/api/queries', () => ({
  deleteCareerFile: jest.fn(),
  reorderCareerFiles: jest.fn(),
  uploadCareerFile: jest.fn(),
}));
jest.mock('../../../shared/auth/sessionChanges', () => ({
  sessionGeneration: jest.fn(),
  recheckSession: jest.fn(),
}));

const values = { start_date: '2020-01-01', end_date: null };
const file = (id: number) => ({
  id,
  name: `${id}`,
  mime: 'application/pdf',
  size: 1,
  revision: 1,
  displayOrder: id,
});
const save = saveCareer as jest.Mock;
const upload = uploadCareerFile as jest.Mock;
const remove = deleteCareerFile as jest.Mock;
const reorder = reorderCareerFiles as jest.Mock;
const generation = sessionGeneration as jest.Mock;

beforeEach(() => {
  jest.resetAllMocks();
  generation.mockReturnValue(1);
  save.mockResolvedValue({ ...values, id: 8 });
  upload.mockResolvedValue(file(3));
  remove.mockResolvedValue(undefined);
  reorder.mockResolvedValue(undefined);
});

it('stages everything and cancel does not mutate', () => {
  const draft = new CareerDraft('education', 5, values, 8, [file(1), file(2)]);

  draft.setValues({ ...values, institution: 'X' });
  draft.remove('existing:1');
  draft.add(new File(['x'], 'a.pdf'));
  draft.move('new:1', 0);
  draft.cancel();
  expect(save).not.toHaveBeenCalled();
  expect(remove).not.toHaveBeenCalled();
  expect(upload).not.toHaveBeenCalled();
  expect(reorder).not.toHaveBeenCalled();
});

it('retains the created id and blocks retry after a rejected upload', async () => {
  const draft = new CareerDraft('education', 5, values);

  draft.add(new File(['x'], 'a.pdf'));
  upload.mockRejectedValueOnce(new ApiError(400, 'invalid')).mockResolvedValueOnce(file(3));
  expect(await draft.save()).toBe(false);
  expect(draft.id).toBe(8);
  expect(draft.journal.map((entry) => entry.operation)).toEqual(['create']);
  expect(draft.isBlocked).toBe(true);
  expect(await draft.save()).toBe(false);
  expect(save).toHaveBeenCalledTimes(1);
  expect(upload).toHaveBeenCalledTimes(1);
});

it.each([
  [new ApiError(0, 'api.error.network'), 'unknown'],
  [new ApiError(500, 'api.error.server'), 'unknown'],
  [new Error('Invalid upload response'), 'unknown'],
  [new ApiError(413, 'backend.error.validation.quotaExceeded'), 'rejected'],
] as const)(
  'classifies upload failure after confirmed create without duplicating the entry: %s',
  async (error, outcome) => {
    const draft = new CareerDraft('education', 5, values);

    draft.add(new File(['x'], 'a.pdf'));
    upload.mockRejectedValueOnce(error).mockResolvedValueOnce(file(3));
    expect(await draft.save()).toBe(false);
    expect(draft.id).toBe(8);
    expect(draft.journal.map((item) => item.operation)).toEqual(['create']);
    expect(draft.failure?.operation).toBe('upload');
    expect(draft.failure?.outcome).toBe(outcome);
    expect(draft.isBlocked).toBe(true);
    expect(await draft.save()).toBe(false);
    expect(save).toHaveBeenCalledTimes(1);
    expect(upload).toHaveBeenCalledTimes(1);
  }
);

it('treats a 201 upload without the promised file metadata as unknown and blocks retry', async () => {
  const draft = new CareerDraft('education', 5, values);

  draft.add(new File(['x'], 'a.pdf'));
  upload.mockResolvedValueOnce(undefined);
  expect(await draft.save()).toBe(false);
  expect(draft.failure).toMatchObject({ operation: 'upload', outcome: 'unknown' });
  expect(draft.journal.map((item) => item.operation)).toEqual(['create']);
  expect(await draft.save()).toBe(false);
  expect(save).toHaveBeenCalledTimes(1);
  expect(upload).toHaveBeenCalledTimes(1);
});

it('deletes against sequential complete snapshots and reorders only with expected revisions', async () => {
  const draft = new CareerDraft('education', 5, values, 8, [file(1), file(2), file(4)]);

  draft.remove('existing:1');
  draft.add(new File(['x'], 'a.pdf'));
  draft.move('new:1', 0);
  expect(await draft.save()).toBe(true);
  expect(remove).toHaveBeenCalledWith('education', 8, 1, 5, [file(1), file(2), file(4)], undefined);
  expect(reorder).toHaveBeenCalledWith('education', 8, [file(3), file(2), file(4)], 5, undefined);
  expect(draft.journal.map((entry) => entry.operation)).toEqual([
    'update',
    'delete',
    'upload',
    'reorder',
  ]);
});

it('retains confirmed deletes and blocks retry after rejection', async () => {
  const draft = new CareerDraft('education', 5, values, 8, [file(1), file(2), file(4)]);

  draft.remove('existing:1');
  draft.remove('existing:2');
  remove.mockResolvedValueOnce(undefined).mockRejectedValueOnce(new ApiError(400, 'invalid'));
  expect(await draft.save()).toBe(false);
  expect(draft.journal.map((entry) => entry.operation)).toEqual(['update', 'delete']);
  expect(await draft.save()).toBe(false);
  expect(remove).toHaveBeenCalledTimes(2);
  expect(save).toHaveBeenCalledTimes(1);
});

it('allows correction after a rejected initial write without confirmed changes', async () => {
  const draft = new CareerDraft('education', 5, values);

  save
    .mockRejectedValueOnce(new ApiError(400, 'invalid'))
    .mockResolvedValueOnce({ ...values, id: 8 });
  expect(await draft.save()).toBe(false);
  expect(draft.isBlocked).toBe(false);
  draft.setValues({ ...values, institution: 'Corrected' });
  expect(await draft.save()).toBe(true);
  expect(save).toHaveBeenLastCalledWith(
    'education',
    { ...values, institution: 'Corrected' },
    undefined,
    5,
    undefined
  );
});

it.each([new ApiError(0, 'network'), new ApiError(500, 'server'), new ApiError(409, 'conflict')])(
  'blocks unsafe retry after an uncertain or conflicting operation',
  async (error) => {
    const draft = new CareerDraft('education', 5, values);

    save.mockRejectedValueOnce(error);
    expect(await draft.save()).toBe(false);
    expect(draft.isBlocked).toBe(true);
    expect(await draft.save()).toBe(false);
    expect(save).toHaveBeenCalledTimes(1);
  }
);

it('prevents double submission and ignores late results after a session change', async () => {
  let resolve!: (value: unknown) => void;

  save.mockReturnValue(
    new Promise((done) => {
      resolve = done;
    })
  );
  const draft = new CareerDraft('education', 5, values);
  const pending = draft.save();

  expect(await draft.save()).toBe(false);
  generation.mockReturnValue(2);
  resolve({ ...values, id: 8 });
  expect(await pending).toBe(false);
  expect(draft.id).toBeUndefined();
  expect(draft.failure?.outcome).toBe('session');
  expect(draft.journal).toEqual([]);
});

it.each(['education', 'experience'] as const)(
  'uses the original sid for each %s draft mutation',
  async (type) => {
    const sid = 'a'.repeat(43);
    const draft = new CareerDraft(type, 5, values, 8, [file(1), file(2)], sid);

    draft.remove('existing:1');
    draft.add(new File(['x'], 'a.pdf'));
    draft.move('new:1', 0);
    expect(await draft.save()).toBe(true);
    expect(save).toHaveBeenCalledWith(type, values, 8, 5, sid);
    expect(remove).toHaveBeenCalledWith(type, 8, 1, 5, [file(1), file(2)], sid);
    expect(upload).toHaveBeenCalledWith(type, 8, expect.any(File), 5, sid);
    expect(reorder).toHaveBeenCalledWith(type, 8, [file(3), file(2)], 5, sid);
  }
);

it('only rebases a draft after confirmation of its original sid', () => {
  const sid = 'a'.repeat(43);
  const draft = new CareerDraft('education', 5, values, undefined, [], sid);

  draft.add(new File(['x'], 'a.pdf'));
  generation.mockReturnValue(2);
  draft.revalidated('b'.repeat(43));
  expect(() => draft.setValues(values)).toThrow();
  draft.revalidated(sid);
  draft.setValues({ ...values, institution: 'Retained' });
  expect(draft.values.institution).toBe('Retained');
  expect(draft.files).toHaveLength(1);
});

it('requests revalidation only for a current session conflict', async () => {
  const draft = new CareerDraft('education', 5, values, undefined, [], 'a'.repeat(43));

  save.mockRejectedValue(new ApiError(409, 'backend.error.conflict.sessionChanged'));
  expect(await draft.save()).toBe(false);
  expect(recheckSession).toHaveBeenCalledTimes(1);
  expect(draft.isBlocked).toBe(true);
});

it('does not invalidate a newer session for an old delayed conflict', async () => {
  let reject!: (error: Error) => void;
  const draft = new CareerDraft('education', 5, values, undefined, [], 'a'.repeat(43));

  save.mockReturnValue(
    new Promise((_, fail) => {
      reject = fail;
    })
  );
  const pending = draft.save();

  generation.mockReturnValue(2);
  reject(new ApiError(409, 'backend.error.conflict.sessionChanged'));
  expect(await pending).toBe(false);
  expect(recheckSession).not.toHaveBeenCalled();
});
