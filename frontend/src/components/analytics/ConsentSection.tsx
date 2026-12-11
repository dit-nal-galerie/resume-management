// src/components/analytics/ConsentSection.tsx
// S-03: Einwilligungs-Status mit "Widerrufen".
// Der Widerruf wird zuerst lokal ausgeführt (Banner erscheint erneut) und
// dann auf dem Server historisiert (user_consent.withdrawn_at).
//
// Hinweis (Sprint-1-Anpassung): Die Sektion ist bewusst NOCH NICHT eingebunden –
// die Analyse selbst gibt es erst mit L-15/L-16 (/stats). Bis dahin bleibt der
// Widerruf Backend-/Context-seitig verfügbar (UT decken das ab); das UI kommt
// mit dem Analytics-Dashboard unter /stats (L-16) an dieser Stelle zurück.

import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useConsent } from '../../shared/consent/ConsentContext';
import Button from '../ui/Button';

type Message = 'success' | 'error' | null;

const ConsentSection: React.FC = () => {
  const { t } = useTranslation();
  const { consent, withdraw } = useConsent();
  const [message, setMessage] = useState<Message>(null);
  const [busy, setBusy] = useState(false);

  const statusKey = !consent
    ? 'consent.statusNone'
    : consent.analytics
      ? 'consent.statusGranted'
      : 'consent.statusNecessary';

  const handleWithdraw = async () => {
    setBusy(true);
    setMessage(null);

    try {
      await withdraw();
      setMessage('success');
    } catch {
      // Lokal wurde trotzdem gesperrt – nur der Serveraufruf ist fehlgeschlagen.
      setMessage('error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section data-testid="consent-section" className="mt-6 rounded-lg border border-gray-200 p-6">
      <h2 className="mb-2 text-xl font-semibold text-gray-900">{t('consent.sectionTitle')}</h2>
      <p className="mb-1 text-gray-700">
        {t('consent.statusLabel')}:{' '}
        <span data-testid="consent-status" className="font-medium">
          {t(statusKey)}
        </span>
      </p>
      <p className="mb-4 text-sm text-gray-600">{t('consent.withdrawHint')}</p>

      {consent && (
        <Button
          type="button"
          variant="danger"
          data-testid="consent-withdraw"
          onClick={handleWithdraw}
          loading={busy}
        >
          {busy ? t('common.loading') : t('consent.withdraw')}
        </Button>
      )}

      {message === 'success' && (
        <p
          data-testid="consent-withdraw-success"
          className="border-success-400 bg-success-100 text-success-700 mt-3 rounded border px-3 py-2 text-sm"
        >
          {t('consent.withdrawSuccess')}
        </p>
      )}

      {message === 'error' && (
        <p
          data-testid="consent-withdraw-error"
          className="border-danger-400 bg-danger-100 text-danger-700 mt-3 rounded border px-3 py-2 text-sm"
        >
          {t('consent.withdrawError')}
        </p>
      )}
    </section>
  );
};

export default ConsentSection;
