import React from 'react';
import { useTranslation } from 'react-i18next';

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
      className="rounded-lg border border-red-300 bg-red-50 p-4 text-sm text-red-800 dark:border-red-800 dark:bg-red-950 dark:text-red-200"
    >
      <p>{t(messageKey)}</p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-2 rounded bg-red-600 px-3 py-1.5 font-medium text-white hover:bg-red-700"
        >
          {t('errorBoundary.retry')}
        </button>
      )}
    </div>
  );
};

export default ApiErrorAlert;
