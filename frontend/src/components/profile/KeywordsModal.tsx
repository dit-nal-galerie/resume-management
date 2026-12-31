import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getUserProfile } from '../../shared/api/queries';
import Modal from '../ui/Modal';
import ProfileKeywords from './ProfileKeywords';

export default function KeywordsModal({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const [keywords, setKeywords] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;

    getUserProfile()
      .then((user) => {
        if (active) setKeywords(user.keywords ?? '');
      })
      .catch(() => {
        if (active) setFailed(true);
      });

    return () => {
      active = false;
    };
  }, []);

  return (
    <Modal
      isOpen
      onClose={() => {
        if (!busy) onClose();
      }}
      title={t('profileKeywords.title')}
      size="md"
    >
      {failed ? (
        <p role="alert">{t('profileKeywords.loadError')}</p>
      ) : keywords === null ? (
        <p role="status">{t('profileKeywords.loadingProfile')}</p>
      ) : (
        <ProfileKeywords initialKeywords={keywords} onBusyChange={setBusy} />
      )}
    </Modal>
  );
}
