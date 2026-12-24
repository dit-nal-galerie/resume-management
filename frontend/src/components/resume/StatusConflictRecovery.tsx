import React from 'react';
import { useTranslation } from 'react-i18next';
import Button from '../ui/Button';

export function reloadCurrentPage() {
  window.location.reload();
}

export default function StatusConflictRecovery() {
  const { t } = useTranslation();

  const reload = () => {
    if (window.confirm(t('resumeStatusRecovery.confirm'))) reloadCurrentPage();
  };

  return (
    <div className="my-4 space-y-3" role="alert">
      <p>{t('backend.error.conflict.statusChanged')}</p>
      <Button type="button" variant="secondary" onClick={reload}>
        {t('resumeStatusRecovery.reload')}
      </Button>
    </div>
  );
}
