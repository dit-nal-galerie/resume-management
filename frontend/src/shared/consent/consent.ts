// src/shared/consent/consent.ts
// Speicherung der Cookie-Einwilligung (Consent) im localStorage.
// Schema: consent.v1 -> { necessary: true, analytics: boolean, ts: number, version: number }
// Siehe ADR-10: anonyme Nutzer entscheiden lokal, angemeldete später über
// die Tabelle user_consent (S-03).

export const CONSENT_STORAGE_KEY = 'consent.v1';
export const CONSENT_VERSION = 1;

export interface ConsentState {
  necessary: true;
  analytics: boolean;
  ts: number;
  version: number;
}

/** Liest die gespeicherte Einwilligung; null = noch nicht entschieden (oder ungültig). */
export const loadConsent = (): ConsentState | null => {
  try {
    const raw = window.localStorage.getItem(CONSENT_STORAGE_KEY);

    if (!raw) {
      return null;
    }

    const parsed = JSON.parse(raw) as Partial<ConsentState>;

    // Alte Versionen oder defekte Daten -> Banner erneut anzeigen.
    if (parsed.version !== CONSENT_VERSION || typeof parsed.analytics !== 'boolean') {
      return null;
    }

    return {
      necessary: true,
      analytics: parsed.analytics,
      ts: typeof parsed.ts === 'number' ? parsed.ts : Date.now(),
      version: CONSENT_VERSION,
    };
  } catch {
    return null;
  }
};

/** Speichert die Einwilligung und gibt den neuen Stand zurück. */
export const saveConsent = (analytics: boolean): ConsentState => {
  const state: ConsentState = {
    necessary: true,
    analytics,
    ts: Date.now(),
    version: CONSENT_VERSION,
  };

  window.localStorage.setItem(CONSENT_STORAGE_KEY, JSON.stringify(state));

  return state;
};

/** Entfernt die Einwilligung (z. B. Widerruf, S-03). */
export const clearConsent = (): void => {
  window.localStorage.removeItem(CONSENT_STORAGE_KEY);
};
