import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { CareerFile, CareerFileType, downloadCareerFile } from '../../shared/api/queries';
import { ApiError } from '../../shared/api/apiRequest';
import { recheckSession, sessionGeneration } from '../../shared/auth/sessionChanges';

export default function SavedCareerThumbnail({
  file,
  type,
  entryId,
  identity,
  sid,
  generation,
}: {
  file: CareerFile;
  type: CareerFileType;
  entryId: number;
  identity: number;
  sid: string;
  generation: number;
}) {
  const { t } = useTranslation();
  const [url, setUrl] = useState<string>();
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    let objectUrl: string | undefined;

    setUrl(undefined);
    setError(false);
    downloadCareerFile(type, entryId, file.id, identity, sid)
      .then((blob) => {
        if (!active || generation !== sessionGeneration()) return;
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
      })
      .catch((cause: unknown) => {
        if (!active || generation !== sessionGeneration()) return;
        if (
          cause instanceof ApiError &&
          cause.status === 409 &&
          cause.messageKey === 'backend.error.conflict.sessionChanged'
        ) {
          recheckSession();
        } else setError(true);
      });

    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [type, entryId, file.id, file.revision, identity, sid, generation]);

  if (error) return <p role="status">{t('careerFiles.error')}</p>;
  if (!url) return <p role="status">{t('careerFiles.loading')}</p>;

  return (
    <img
      src={url}
      alt={file.name}
      className="h-16 w-16 max-w-full object-cover"
      onError={() => setError(true)}
    />
  );
}
