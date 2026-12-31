import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CareerFile, CareerFileType, downloadCareerFile } from '../../shared/api/queries';
import Modal from '../ui/Modal';
import { recheckSession, sessionGeneration } from '../../shared/auth/sessionChanges';
import { ApiError } from '../../shared/api/apiRequest';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faFileLines } from '@fortawesome/free-regular-svg-icons';
import { previewBlob, previewType } from './previewTypes';
import CareerPdfPreview from './CareerPdfPreview';

export default function CareerFilePreview({
  file,
  type,
  entryId,
  identity,
  sid,
  generation,
  inline = false,
}: {
  file: CareerFile;
  type: CareerFileType;
  entryId: number;
  identity: number;
  sid?: string;
  generation?: number;
  inline?: boolean;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState(false);
  const kind = previewType(file.mime);
  const isImage = kind === 'image';
  const shouldLoad = !!kind && (isImage || open);

  useEffect(() => {
    if (!shouldLoad) return;
    let active = true;
    let objectUrl: string | null = null;

    setError(false);
    (sid
      ? downloadCareerFile(type, entryId, file.id, identity, sid)
      : downloadCareerFile(type, entryId, file.id, identity)
    )
      .then((blob) => {
        if (!active || (generation !== undefined && generation !== sessionGeneration())) return;
        objectUrl = URL.createObjectURL(previewBlob(blob, file.mime));
        setUrl(objectUrl);
      })
      .catch((cause: unknown) => {
        if (!active || (generation !== undefined && generation !== sessionGeneration())) return;
        if (
          cause instanceof ApiError &&
          cause.status === 409 &&
          (cause.messageKey === 'backend.error.conflict.sessionChanged' ||
            cause.messageKey === 'backend.error.auth.identityChanged')
        )
          recheckSession();
        else setError(true);
      });

    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      setUrl(null);
    };
  }, [shouldLoad, type, entryId, file.id, file.revision, file.mime, identity, sid, generation]);

  return (
    <>
      <button
        type="button"
        className="career-thumbnail-preview flex h-36 w-36 max-w-full flex-col items-center justify-center gap-2 rounded border p-1 text-sm focus-visible:outline focus-visible:outline-2"
        aria-label={`${t('careerFiles.preview')} ${file.name}`}
        onClick={() => setOpen((value) => (inline ? !value : true))}
        aria-expanded={inline ? open : undefined}
      >
        {isImage && url ? (
          <img src={url} alt="" className="career-thumbnail-image h-16 w-16 object-cover" />
        ) : isImage && !error ? (
          <span role="status">{t('careerFiles.loading')}</span>
        ) : isImage ? (
          <span>{t('careerFiles.error')}</span>
        ) : (
          <>
            <FontAwesomeIcon icon={faFileLines} className="text-3xl" aria-hidden="true" />
            <span>{t('careerFiles.preview')}</span>
          </>
        )}
      </button>
      {inline ? (
        open && (
          <div className="mt-2 min-w-0">
            {error || !kind ? (
              <p role="alert">{t(kind ? 'careerFiles.error' : 'careerFiles.invalidType')}</p>
            ) : url ? (
              isImage ? (
                <img src={url} alt={file.name} className="max-h-[40vh] max-w-full object-contain" />
              ) : (
                <CareerPdfPreview url={url} name={file.name} />
              )
            ) : (
              <p role="status">{t('careerFiles.loading')}</p>
            )}
          </div>
        )
      ) : (
        <Modal isOpen={open} onClose={() => setOpen(false)} title={file.name} size="lg">
          {error || !kind ? (
            <p role="alert">{t(kind ? 'careerFiles.error' : 'careerFiles.invalidType')}</p>
          ) : url ? (
            file.mime === 'application/pdf' ? (
              <CareerPdfPreview url={url} name={file.name} />
            ) : (
              <img
                src={url}
                alt={file.name}
                className="mx-auto max-h-[60vh] max-w-full object-contain"
              />
            )
          ) : (
            <p role="status">{t('careerFiles.loading')}</p>
          )}
        </Modal>
      )}
    </>
  );
}
