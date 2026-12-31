import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faTrashCan } from '@fortawesome/free-regular-svg-icons';
import { faChevronDown, faChevronUp } from '@fortawesome/free-solid-svg-icons';
import { useTranslation } from 'react-i18next';
import { listCareerFiles } from '../../shared/api/queries';
import { ApiError } from '../../shared/api/apiRequest';
import {
  useSessionIdentity,
  useSessionSid,
  useVerifiedSessionGeneration,
} from '../../shared/auth/sessionIdentity';
import { recheckSession, sessionGeneration } from '../../shared/auth/sessionChanges';
import FileUpload from '../ui/FileUpload';
import InputGroup from '../ui/InputGroup';
import Modal from '../ui/Modal';
import { CareerCategory, CareerEntry, CareerType, careerErrors, fields } from './careerData';
import { CareerDraft } from './careerDraft';
import CareerFilePreview from './CareerFilePreview';
import StagedFilePreview from './StagedFilePreview';
import { previewType } from './previewTypes';

const button = 'min-h-11 rounded border px-3 py-2 text-sm disabled:opacity-50';

export default function CareerEditor({
  type,
  category,
  entry,
  onClose,
}: {
  type: CareerType;
  category: CareerCategory;
  entry?: CareerEntry;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const identity = useSessionIdentity();
  const sid = useSessionSid();
  const verifiedGeneration = useVerifiedSessionGeneration();
  const [draft, setDraft] = useState<CareerDraft>();
  const [loadError, setLoadError] = useState(false);
  const [saving, setSaving] = useState(false);
  const [started, setStarted] = useState(false);
  const [invalid, setInvalid] = useState(false);
  const [invalidFileType, setInvalidFileType] = useState(false);
  const [discarded, setDiscarded] = useState(false);
  const [, render] = useState(0);
  const lock = useRef(false);
  const mounted = useRef(false);
  const generation = useRef(sessionGeneration());
  const pendingFiles = useRef<File[]>([]);
  const draftSid = useRef<string>();

  useEffect(() => {
    mounted.current = true;

    return () => {
      mounted.current = false;
    };
  }, []);

  useLayoutEffect(() => {
    if (sid && verifiedGeneration === sessionGeneration() && draft?.revalidated(sid)) {
      pendingFiles.current.forEach((file) => draft.add(file));
      pendingFiles.current = [];
      generation.current = verifiedGeneration;
      render((n) => n + 1);
    }
  }, [sid, verifiedGeneration, draft]);

  useEffect(() => {
    let active = true;

    if (draft || discarded) return;
    if (identity === undefined || !sid || verifiedGeneration !== sessionGeneration()) return;
    setLoadError(false);
    const values = { start_date: '', end_date: null, ...entry, category };

    if (entry) delete (values as Partial<CareerEntry>).id;
    const load = entry ? listCareerFiles(type, entry.id, identity, sid) : Promise.resolve([]);

    load
      .then((files) => {
        if (active && verifiedGeneration === sessionGeneration()) {
          draftSid.current = sid;
          setDraft(new CareerDraft(type, identity, values, entry?.id, files, sid));
        }
      })
      .catch((error: unknown) => {
        if (!active || verifiedGeneration !== sessionGeneration()) return;
        if (
          error instanceof ApiError &&
          error.status === 409 &&
          error.messageKey === 'backend.error.conflict.sessionChanged'
        ) {
          recheckSession();

          return;
        }
        setLoadError(true);
      });

    return () => {
      active = false;
    };
  }, [type, category, entry, identity, sid, verifiedGeneration, draft, discarded]);

  const refresh = () => render((n) => n + 1);
  const close = () => {
    if (lock.current) return;
    draft?.cancel();
    onClose();
  };
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!draft || lock.current || draft.isBlocked || generation.current !== sessionGeneration())
      return;
    if (Object.keys(careerErrors(type, draft.values)).length) {
      setInvalid(true);

      return;
    }
    lock.current = true;
    setSaving(true);
    setStarted(true);
    try {
      if (await draft.save()) {
        if (mounted.current && generation.current === sessionGeneration()) onClose();
      } else if (mounted.current) {
        const error = draft.failure?.error;

        if (
          error instanceof ApiError &&
          error.status === 409 &&
          error.messageKey === 'backend.error.conflict.sessionChanged'
        ) {
          setDiscarded(true);
          setDraft(undefined);
        } else {
          if (!draft.isBlocked) setStarted(false);
          refresh();
        }
      }
    } finally {
      lock.current = false;
      if (mounted.current) setSaving(false);
    }
  };
  const values = draft?.values;
  const errors = values && invalid ? careerErrors(type, values) : {};
  const sessionChanged = generation.current !== sessionGeneration();
  const disabled = saving || started || sessionChanged;
  const sessionVerified = identity !== undefined && verifiedGeneration === sessionGeneration();
  const legacySession = sessionVerified && !sid;

  if (discarded) return null;

  return (
    <Modal
      isOpen
      onClose={close}
      title={t(entry ? 'career.edit' : 'career.add')}
      size="lg"
      footer={
        <>
          <button
            className={button}
            type="submit"
            form={`${category}-draft`}
            disabled={!draft || saving || draft.isBlocked || sessionChanged}
          >
            {t('career.save')}
          </button>
          <button className={button} type="button" disabled={saving} onClick={close}>
            {t('career.cancel')}
          </button>
        </>
      }
    >
      {!draft && legacySession && <p role="alert">{t('careerDraft.signInAgain')}</p>}
      {!draft && sessionVerified && sid && loadError && (
        <p role="alert">{t(entry ? 'careerDraft.loadFilesError' : 'careerDraft.prepareError')}</p>
      )}
      {!draft && !legacySession && !(sessionVerified && sid && loadError) && (
        <p role="status">{t('careerDraft.loading')}</p>
      )}
      {draft && values && (
        <form
          id={`${category}-draft`}
          onSubmit={(event) => void submit(event)}
          noValidate
          className="space-y-3"
        >
          {sessionChanged && <p role="alert">{t('careerDraft.session')}</p>}
          {draft.failure && (
            <div role="alert">
              <p>
                {t(
                  draft.failure.outcome === 'rejected' && draft.isBlocked
                    ? 'careerDraft.rejectedBlocked'
                    : `careerDraft.${draft.failure.outcome}`
                )}
              </p>
              <p>
                {t('careerDraft.unconfirmedStep', {
                  step: t(`careerDraft.steps.${draft.failure.operation}`),
                })}
              </p>
              {draft.failure.outcome === 'rejected' &&
                draft.failure.error instanceof ApiError &&
                draft.failure.error.messageKey === 'backend.error.validation.quotaExceeded' && (
                  <p>{t('careerFiles.quotaExceeded')}</p>
                )}
              {draft.failure.outcome === 'rejected' &&
                draft.failure.error instanceof ApiError &&
                draft.failure.error.messageKey === 'backend.error.validation.fileTooLarge' && (
                  <p>{t('careerFiles.fileTooLarge')}</p>
                )}
              {draft.journal.length > 0 && (
                <>
                  <p>{t('careerDraft.partial', { count: draft.journal.length })}</p>
                  <ul>
                    {draft.journal.map((item, index) => (
                      <li key={`${item.operation}-${index}`}>
                        {t(`careerDraft.operations.${item.operation}`)} {item.fileKey ?? ''}
                      </li>
                    ))}
                  </ul>
                </>
              )}
              {draft.id !== undefined && <p>{t('careerDraft.entryId', { id: draft.id })}</p>}
            </div>
          )}
          {invalid && Object.keys(errors).length > 0 && <p role="alert">{t('career.invalid')}</p>}
          {fields[type].map((field) => {
            const props = {
              id: `${category}-${field}`,
              required: field !== 'end_date',
              'aria-invalid': !!errors[field],
              'aria-describedby': errors[field] ? `${category}-${field}-error` : undefined,
              value: values[field] ?? '',
              onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
                draft.setValues({
                  ...draft.values,
                  [field]: event.target.value || (field === 'end_date' ? null : ''),
                });
                refresh();
              },
            };

            return (
              <div key={field}>
                {field === 'responsibilities' ? (
                  <>
                    <label htmlFor={props.id} className="block text-sm font-medium">
                      {t(`career.fields.${field}`)} *
                    </label>
                    <textarea
                      {...props}
                      disabled={disabled}
                      className="min-h-11 w-full min-w-0 rounded border px-3 py-2 text-base"
                    />
                  </>
                ) : (
                  <InputGroup
                    {...props}
                    label={`${t(`career.fields.${field}`)}${field !== 'end_date' ? ' *' : ''}`}
                    type={field.endsWith('_date') ? 'date' : 'text'}
                    isDisabled={disabled}
                  />
                )}
                {errors[field] && (
                  <p id={`${category}-${field}-error`} className="text-sm text-red-700">
                    {t(`career.validation.${errors[field]}`)}
                  </p>
                )}
              </div>
            );
          })}
          <FileUpload
            label={t('careerFiles.upload')}
            multiple
            staging
            accept=".pdf,.jpg,.jpeg,.png,.webp"
            disabled={disabled}
            onChange={(files) => {
              if (files.some((file) => !previewType(file.type))) {
                setInvalidFileType(true);

                return;
              }
              setInvalidFileType(false);
              if (generation.current !== sessionGeneration()) pendingFiles.current.push(...files);
              else files.forEach((file) => draft.add(file));
              refresh();
            }}
          />
          {invalidFileType && <p role="alert">{t('careerFiles.invalidType')}</p>}
          <ul className="space-y-2">
            {draft.files.map((item, index, all) => (
              <li key={item.key} className="min-w-0 rounded border p-2">
                {item.kind === 'new' && !sessionChanged && <StagedFilePreview file={item.file} />}
                {item.kind === 'existing' &&
                  draft.id !== undefined &&
                  identity !== undefined &&
                  sid &&
                  sid === draftSid.current &&
                  !sessionChanged &&
                  verifiedGeneration === generation.current && (
                    <CareerFilePreview
                      file={item.file}
                      type={type}
                      entryId={draft.id}
                      identity={identity}
                      sid={sid}
                      generation={generation.current}
                      inline
                    />
                  )}
                <p className="break-all">{item.file.name}</p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className={`${button} min-w-11`}
                    disabled={disabled}
                    aria-label={`${t('careerFiles.delete')} ${item.file.name}`}
                    onClick={() => {
                      draft.remove(item.key);
                      refresh();
                    }}
                  >
                    <FontAwesomeIcon icon={faTrashCan} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className={`${button} min-w-11`}
                    disabled={disabled || index === 0}
                    aria-label={`${t('careerFiles.moveUp')} ${item.file.name}`}
                    onClick={() => {
                      draft.move(item.key, index - 1);
                      refresh();
                    }}
                  >
                    <FontAwesomeIcon icon={faChevronUp} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className={`${button} min-w-11`}
                    disabled={disabled || index === all.length - 1}
                    aria-label={`${t('careerFiles.moveDown')} ${item.file.name}`}
                    onClick={() => {
                      draft.move(item.key, index + 1);
                      refresh();
                    }}
                  >
                    <FontAwesomeIcon icon={faChevronDown} aria-hidden="true" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </form>
      )}
    </Modal>
  );
}
