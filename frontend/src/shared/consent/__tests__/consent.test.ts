// src/shared/consent/__tests__/consent.test.ts
import {
  clearConsent,
  CONSENT_STORAGE_KEY,
  CONSENT_VERSION,
  loadConsent,
  saveConsent,
} from '../consent';

describe('consent storage', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('gibt null zurück, wenn noch keine Entscheidung getroffen wurde', () => {
    expect(loadConsent()).toBeNull();
  });

  it('speichert und lädt die Einwilligung', () => {
    saveConsent(true);

    const loaded = loadConsent();

    expect(loaded).not.toBeNull();
    expect(loaded?.necessary).toBe(true);
    expect(loaded?.analytics).toBe(true);
    expect(loaded?.version).toBe(CONSENT_VERSION);
    expect(typeof loaded?.ts).toBe('number');
  });

  it('speichert "nur notwendige" als analytics=false', () => {
    saveConsent(false);

    expect(loadConsent()?.analytics).toBe(false);
  });

  it('ignoriert defekte JSON-Daten und zeigt das Banner erneut', () => {
    window.localStorage.setItem(CONSENT_STORAGE_KEY, '{kaputt');

    expect(loadConsent()).toBeNull();
  });

  it('ignoriert alte Versionen (Version-Mismatch)', () => {
    window.localStorage.setItem(
      CONSENT_STORAGE_KEY,
      JSON.stringify({ necessary: true, analytics: true, ts: 1, version: 0 })
    );

    expect(loadConsent()).toBeNull();
  });

  it('ignoriert falschen Typ für analytics', () => {
    window.localStorage.setItem(
      CONSENT_STORAGE_KEY,
      JSON.stringify({ necessary: true, analytics: 'yes', ts: 1, version: CONSENT_VERSION })
    );

    expect(loadConsent()).toBeNull();
  });

  it('clearConsent entfernt den Eintrag', () => {
    saveConsent(true);
    clearConsent();

    expect(loadConsent()).toBeNull();
    expect(window.localStorage.getItem(CONSENT_STORAGE_KEY)).toBeNull();
  });
});
