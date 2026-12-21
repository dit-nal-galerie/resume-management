import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import Modal from '../ui/Modal';
import { useProfilePhoto } from './useProfilePhoto';

export default function ProfilePhoto() {
  const { t } = useTranslation();
  const { url, busy, error, upload, remove } = useProfilePhoto();
  const [previewOpen, setPreviewOpen] = useState(false);

  return (
    <section className="mb-6 min-w-0 rounded-lg border p-4" aria-labelledby="photo-title">
      <h2 id="photo-title" className="mb-3 text-lg font-semibold">
        {t('profilePhoto.title')}
      </h2>
      {url ? (
        <>
          <button
            type="button"
            className="mb-3 block rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
            aria-label={t('profilePhoto.openPreview')}
            onClick={() => setPreviewOpen(true)}
          >
            <img
              src={url}
              alt={t('profilePhoto.alt')}
              className="h-32 w-32 max-w-full rounded object-cover"
            />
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
        </>
      ) : (
        <p className="mb-3">{t('profilePhoto.empty')}</p>
      )}
      <p id="photo-help" className="mb-2 text-sm">
        {t('profilePhoto.help')}
      </p>
      <label htmlFor="profile-photo" className="block font-medium">
        {t('profilePhoto.choose')}
      </label>
      <input
        id="profile-photo"
        className="my-2 block min-h-11 w-full max-w-full text-sm"
        type="file"
        accept="image/jpeg,image/png,image/webp"
        aria-describedby="photo-help"
        disabled={busy}
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];

          event.currentTarget.value = '';
          if (file) void upload(file);
        }}
      />
      {url && (
        <button
          type="button"
          className="min-h-11 rounded border px-4"
          disabled={busy}
          onClick={() => void remove()}
        >
          {t('profilePhoto.delete')}
        </button>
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
