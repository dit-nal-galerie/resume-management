// src/components/common/ConsentBanner.tsx
// Cookie-Consent-Banner (S-01): unten fixiert, erscheint bis zur Entscheidung.
// "Einstellungen" öffnet einen Dialog mit zwei Schaltern – "Notwendig" ist
// immer aktiv und deaktiviert (kann nicht abgewählt werden).

import React, { useState } from 'react';
import { Dialog } from '@headlessui/react';
import { useTranslation } from 'react-i18next';

import { useConsent } from '../../shared/consent/ConsentContext';
import ButtonIcon from '../ui/ButtonIcon';
import { faFloppyDisk } from '@fortawesome/free-solid-svg-icons';

const ConsentBanner: React.FC = () => {
  const { t } = useTranslation();
  const { decided, acceptAll, acceptNecessary, saveSettings } = useConsent();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [analytics, setAnalytics] = useState(false);

  const openSettings = () => {
    setAnalytics(false);
    setSettingsOpen(true);
  };

  const saveAndClose = () => {
    saveSettings(analytics);
    setSettingsOpen(false);
  };

  if (decided) {
    return null;
  }

  return (
    <>
      <div
        className="fixed inset-x-0 bottom-0 z-40 border-t border-gray-200 bg-white p-4 shadow-[0_-2px_10px_rgba(0,0,0,0.1)]"
        role="region"
        aria-label={t('consent.title')}
        data-testid="consent-banner"
      >
        <div className="mx-auto flex max-w-5xl flex-col gap-3 md:flex-row md:items-center">
          <p className="flex-1 text-sm text-gray-700">
            <span className="font-semibold">{t('consent.title')}</span> {t('consent.text')}
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="rounded-md bg-blue-500 px-4 py-2 text-sm font-medium text-white hover:bg-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-300"
              onClick={acceptNecessary}
            >
              {t('consent.necessaryOnly')}
            </button>
            <button
              type="button"
              className="rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-gray-300"
              onClick={openSettings}
            >
              {t('consent.settings')}
            </button>
            <button
              type="button"
              className="rounded-md bg-green-600 px-4 py-2 text-sm font-medium text-white hover:bg-green-700 focus:outline-none focus:ring-2 focus:ring-green-300"
              onClick={acceptAll}
            >
              {t('consent.acceptAll')}
            </button>
          </div>
        </div>
      </div>

      <Dialog
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        className="fixed inset-0 z-50 overflow-y-auto"
      >
        <div className="flex min-h-screen items-center justify-center px-4">
          <div className="fixed inset-0 bg-black opacity-30" aria-hidden="true" />

          <div className="relative z-10 w-full max-w-md rounded-xl bg-white p-6 shadow-lg">
            <Dialog.Title className="mb-4 text-xl font-bold">{t('consent.title')}</Dialog.Title>

            <div className="flex items-center justify-between border-b border-gray-100 py-3">
              <div className="pr-4">
                <p className="font-medium text-gray-900">{t('consent.necessary')}</p>
                <p className="text-sm text-gray-600">{t('consent.necessaryHint')}</p>
              </div>
              <input
                type="checkbox"
                checked
                disabled
                readOnly
                aria-label={t('consent.necessary')}
                className="h-5 w-5 cursor-not-allowed opacity-60"
              />
            </div>

            <div className="flex items-center justify-between py-3">
              <div className="pr-4">
                <p className="font-medium text-gray-900">{t('consent.analytics')}</p>
                <p className="text-sm text-gray-600">{t('consent.analyticsHint')}</p>
              </div>
              <input
                type="checkbox"
                checked={analytics}
                onChange={(e) => setAnalytics(e.target.checked)}
                aria-label={t('consent.analytics')}
                className="h-5 w-5 cursor-pointer"
              />
            </div>

            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                className="rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-gray-300"
                onClick={() => setSettingsOpen(false)}
              >
                {t('common.cancel')}
              </button>
              <button
                type="button"
                className="rounded-md bg-blue-500 px-4 py-2 text-sm font-medium text-white hover:bg-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-300"
                onClick={saveAndClose}
              >
                <ButtonIcon icon={faFloppyDisk} />
                {t('consent.save')}
              </button>
            </div>
          </div>
        </div>
      </Dialog>
    </>
  );
};

export default ConsentBanner;
