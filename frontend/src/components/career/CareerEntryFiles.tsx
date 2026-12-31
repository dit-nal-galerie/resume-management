import React from 'react';
import { useTranslation } from 'react-i18next';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faTrashCan } from '@fortawesome/free-regular-svg-icons';
import { faChevronLeft, faChevronRight } from '@fortawesome/free-solid-svg-icons';
import { CareerFileType } from '../../shared/api/queries';
import { useCareerFiles } from './useCareerFiles';
import {
  useSessionIdentity,
  useSessionSid,
  useVerifiedSessionGeneration,
} from '../../shared/auth/sessionIdentity';
import { sessionGeneration } from '../../shared/auth/sessionChanges';
import CareerFilePreview from './CareerFilePreview';
import './careerThumbnailActions.css';

const button =
  'min-h-11 rounded border px-3 py-2 text-sm focus-visible:outline focus-visible:outline-2 disabled:opacity-50';

export default function CareerEntryFiles({ type, id }: { type: CareerFileType; id: number }) {
  const identity = useSessionIdentity();
  const sid = useSessionSid();
  const generation = useVerifiedSessionGeneration();

  return identity === undefined ||
    !sid ||
    generation === undefined ||
    generation !== sessionGeneration() ? null : (
    <CareerEntryFilesForUser
      key={`${identity}:${sid}:${generation}:${type}:${id}`}
      type={type}
      id={id}
      identity={identity}
      sid={sid}
      generation={generation}
    />
  );
}

function CareerEntryFilesForUser({
  type,
  id,
  identity,
  sid,
  generation,
}: {
  type: CareerFileType;
  id: number;
  identity: number;
  sid: string;
  generation: number;
}) {
  const { t } = useTranslation();
  const { files, busy, error, retry, remove, move, unverified } = useCareerFiles(
    type,
    id,
    identity,
    sid,
    generation
  );
  const action =
    'career-thumbnail-action absolute flex h-11 w-11 items-center justify-center rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-700 disabled:opacity-40';

  return (
    <div className="mt-4 min-w-0 space-y-2">
      <h4 className="font-semibold">{t('careerFiles.title')}</h4>
      {busy && <p role="status">{t('careerFiles.loading')}</p>}
      {error && (
        <div role="alert">
          <p>{t(`careerFiles.${error}`)}</p>
          <button type="button" className={button} disabled={busy} onClick={retry}>
            {t('career.retry')}
          </button>
        </div>
      )}
      <ul className="flex min-w-0 flex-wrap gap-2">
        {files.map((file, index) => (
          <li key={file.id} className="career-thumbnail relative min-w-0 max-w-full">
            <CareerFilePreview
              file={file}
              type={type}
              entryId={id}
              identity={identity}
              sid={sid}
              generation={generation}
            />
            <button
              type="button"
              className={`${action} right-0 top-0`}
              aria-label={`${t('careerFiles.deleteFile')} ${file.name}`}
              disabled={busy || unverified}
              onClick={() => remove(file.id)}
            >
              <span className="career-thumbnail-action-icon">
                <FontAwesomeIcon icon={faTrashCan} aria-hidden="true" />
              </span>
            </button>
            <button
              type="button"
              className={`${action} left-0 top-1/2 -translate-y-1/2`}
              aria-label={`${t('careerFiles.moveLeft')} ${file.name}`}
              disabled={busy || unverified || index === 0}
              onClick={() => move(index, index - 1)}
            >
              <span className="career-thumbnail-action-icon">
                <FontAwesomeIcon icon={faChevronLeft} aria-hidden="true" />
              </span>
            </button>
            <button
              type="button"
              className={`${action} right-0 top-1/2 -translate-y-1/2`}
              aria-label={`${t('careerFiles.moveRight')} ${file.name}`}
              disabled={busy || unverified || index === files.length - 1}
              onClick={() => move(index, index + 1)}
            >
              <span className="career-thumbnail-action-icon">
                <FontAwesomeIcon icon={faChevronRight} aria-hidden="true" />
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
