import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faFileLines } from '@fortawesome/free-regular-svg-icons';
import { previewBlob, previewType } from './previewTypes';
import CareerPdfPreview from './CareerPdfPreview';

export default function StagedFilePreview({ file }: { file: File }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState<string>();
  const kind = previewType(file.type);
  const isImage = kind === 'image';

  useEffect(() => {
    if (!kind || (!open && !isImage)) return;
    const objectUrl = URL.createObjectURL(previewBlob(file, file.type));

    setUrl(objectUrl);

    return () => {
      URL.revokeObjectURL(objectUrl);
      setUrl(undefined);
    };
  }, [file, open, isImage, kind]);

  return (
    <div className="min-w-0">
      <button
        type="button"
        className="flex min-h-11 min-w-11 items-center gap-2 rounded border px-3 py-2 text-sm focus-visible:outline focus-visible:outline-2"
        aria-label={`${t('careerFiles.preview')} ${file.name}`}
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        {isImage && url ? (
          <img src={url} alt="" className="h-16 w-16 max-w-full object-cover" />
        ) : (
          <>
            <FontAwesomeIcon icon={faFileLines} aria-hidden="true" />
            {t('careerFiles.preview')}
          </>
        )}
      </button>
      {open &&
        url &&
        (isImage ? (
          <img src={url} alt={file.name} className="mt-2 max-h-[40vh] max-w-full object-contain" />
        ) : (
          <CareerPdfPreview url={url} name={file.name} />
        ))}
      {open && !kind && <p role="alert">{t('careerFiles.invalidType')}</p>}
    </div>
  );
}
