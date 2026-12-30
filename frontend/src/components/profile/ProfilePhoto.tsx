import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import Modal from '../ui/Modal';
import FileUpload from '../ui/FileUpload';
import { useProfilePhoto } from './useProfilePhoto';

type PhotoState = ReturnType<typeof useProfilePhoto>;

export default function ProfilePhoto({
  photo,
  disabled = false,
}: {
  photo: PhotoState;
  disabled?: boolean;
}) {
  const { t } = useTranslation();
  const { url, name, busy, error, upload, remove } = photo;
  const [previewOpen, setPreviewOpen] = useState(false);

  return (
    <section className="mb-6 min-w-0 rounded-lg border p-4" aria-labelledby="photo-title">
      <h2 id="photo-title" className="mb-3 text-lg font-semibold">
        {t('profilePhoto.title')}
      </h2>
      {!url && <p className="mb-3">{t('profilePhoto.empty')}</p>}
      <p id="photo-help" className="mb-2 text-sm">
        {t('profilePhoto.help')}
      </p>
      <FileUpload
        label={t('profilePhoto.choose')}
        accept="image/jpeg,image/png,image/webp"
        describedBy="photo-help"
        disabled={busy || disabled}
        staging
        onChange={([file]) => upload(file)}
      />
      {url && (
        <div className="mt-2 flex min-w-0 items-center gap-2 rounded border p-2">
          <button
            type="button"
            className="block min-h-11 min-w-11 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
            aria-label={t('profilePhoto.openPreview')}
            onClick={() => setPreviewOpen(true)}
          >
            <img
              src={url}
              alt={t('profilePhoto.alt')}
              className="h-12 w-12 max-w-full rounded object-cover"
            />
          </button>
          <span className="min-w-0 flex-1 break-words text-sm">
            {name ?? t('profilePhoto.title')}
          </span>
          <button
            type="button"
            className="min-h-11 min-w-11 rounded"
            disabled={busy || disabled}
            onClick={remove}
            aria-label={t('profilePhoto.delete')}
          >
            <span aria-hidden="true">×</span>
          </button>
          <Modal
            isOpen={previewOpen}
            onClose={() => setPreviewOpen(false)}
            title={t('profilePhoto.previewTitle')}
            size="lg"
          >
            <img
              src={url}
              alt={t('profilePhoto.alt')}
              className="mx-auto max-h-[60vh] max-w-full object-contain"
            />
          </Modal>
        </div>
      )}
      {busy && <p role="status">{t('common.loading')}</p>}
      {error && (
        <p role="alert" className="mt-2 text-red-700">
          {t(error)}
        </p>
      )}
    </section>
  );
}
