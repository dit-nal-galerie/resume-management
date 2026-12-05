// src/shared/consent/ConsentContext.tsx
// Globaler Consent-Zustand: gelesen beim Start, geschrieben über den Banner
// bzw. die Einstellungen. `consent === null` bedeutet "noch nicht entschieden"
// -> ConsentBanner wird angezeigt.
//
// S-03: angemeldete Nutzer synchronisieren mit dem Server (user_consent):
// - Serverentscheidung gewinnt gegenüber dem localStorage (auch Widerruf),
// - eine rein lokale Entscheidung wird nach dem Login hochgeladen,
// - jede Aktion wird zusätzlich fire-and-forget an den Server gesendet.

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

import { getMeConsent, saveMeConsent, withdrawMeConsent } from '../api/queries';
import type { ConsentState } from './consent';
import { clearConsent, loadConsent, saveConsent } from './consent';

interface ConsentContextValue {
  consent: ConsentState | null;
  /** true, sobald eine Entscheidung gespeichert ist (Banner aus). */
  decided: boolean;
  acceptAll: () => void;
  acceptNecessary: () => void;
  saveSettings: (analytics: boolean) => void;
  /** Widerruf: lokal löschen (Banner wieder da) + auf dem Server widerrufen. */
  withdraw: () => Promise<void>;
  /** Holt die Serverentscheidung und spiegelt sie in localStorage (S-03). */
  syncWithServer: () => Promise<void>;
}

const ConsentContext = createContext<ConsentContextValue | undefined>(undefined);

export const ConsentProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [consent, setConsent] = useState<ConsentState | null>(() => loadConsent());

  /** Entscheidung an den Server spiegeln – Fehler sind unkritisch (anonym/offline). */
  const pushToServer = useCallback((state: ConsentState) => {
    void saveMeConsent(state.analytics, state.version).catch(() => undefined);
  }, []);

  const acceptAll = useCallback(() => {
    const next = saveConsent(true);

    setConsent(next);
    pushToServer(next);
  }, [pushToServer]);

  const acceptNecessary = useCallback(() => {
    const next = saveConsent(false);

    setConsent(next);
    pushToServer(next);
  }, [pushToServer]);

  const saveSettings = useCallback(
    (analytics: boolean) => {
      const next = saveConsent(analytics);

      setConsent(next);
      pushToServer(next);
    },
    [pushToServer]
  );

  const withdraw = useCallback(async () => {
    // Zuerst lokal sperren: die Analyse ist sofort gestoppt, auch offline.
    clearConsent();
    setConsent(null);

    // Wirft bei Serverfehlern – der Caller entscheidet, wie er meldet.
    await withdrawMeConsent();
  }, []);

  const syncWithServer = useCallback(async () => {
    try {
      const result = await getMeConsent();

      if (!result.auth) {
        return; // nicht eingeloggt -> lokale Entscheidung gilt
      }

      const server = result.consent;
      const local = loadConsent();

      if (server === null) {
        // Angemeldet, aber ohne Entscheidung: lokale Entscheidung hochladen.
        if (local) {
          await saveMeConsent(local.analytics, local.version);
        }

        return;
      }

      if (server.withdrawnAt !== null) {
        // Widerruf auf dem Server -> lokal löschen, Banner erneut anzeigen.
        if (local) {
          clearConsent();
          setConsent(null);
        }

        return;
      }

      if (!local || local.analytics !== server.analytics) {
        setConsent(saveConsent(server.analytics));
      }
    } catch {
      // Server nicht erreichbar -> localStorage bleibt maßgeblich.
    }
  }, []);

  // Beim Start (und nach dem Login, siehe Login.tsx) abgleichen.
  useEffect(() => {
    void syncWithServer();
  }, [syncWithServer]);

  const value = useMemo(
    () => ({
      consent,
      decided: consent !== null,
      acceptAll,
      acceptNecessary,
      saveSettings,
      withdraw,
      syncWithServer,
    }),
    [consent, acceptAll, acceptNecessary, saveSettings, withdraw, syncWithServer]
  );

  return <ConsentContext.Provider value={value}>{children}</ConsentContext.Provider>;
};

export const useConsent = (): ConsentContextValue => {
  const ctx = useContext(ConsentContext);

  if (!ctx) {
    throw new Error('useConsent must be used within ConsentProvider');
  }

  return ctx;
};
