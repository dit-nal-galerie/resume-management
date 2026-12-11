import React from 'react';
import { useTranslation } from 'react-i18next';

import Button from './Button';

interface ApiErrorAlertProps {
  /** i18n-Key des Fehlers (ApiError.messageKey). */
  messageKey: string;
  /** Optionaler Neustart-Button (z. B. Daten neu laden). */
  onRetry?: () => void;
}

/**
 * S-06: Display eines API-Fehlers an der Fundstelle.
 * Rollen-Pflicht (role="alert") für Screenreader; Text kommt per i18n.
 * Transport (apiRequest) und Render-Fallback (ErrorBoundary) sind andere Module.
 */
const ApiErrorAlert: React.FC<ApiErrorAlertProps> = ({ messageKey, onRetry }) => {
  const { t } = useTranslation();

  return (
    <div
      role="alert"
      className="border-danger-300 bg-danger-50 text-danger-800 dark:border-danger-800 dark:bg-danger-950 dark:text-danger-200 rounded-lg border p-4 text-sm"
    >
      <p>{t(messageKey)}</p>
      {onRetry && (
        <Button type="button" variant="danger" className="mt-2" onClick={onRetry}>
          {t('errorBoundary.retry')}
        </Button>
      )}
    </div>
  );
};

export default ApiErrorAlert;
