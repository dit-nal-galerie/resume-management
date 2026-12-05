// src/utils/i18n/__tests__/languageDetection.test.ts
// Regression-Test zum Bug "Beim ersten Laden wird die Seite als Englisch erkannt".
// Spec: System-/Detektierte Sprache in ['de', 'en'] → diese Sprache,
//       nicht in der Liste → Englisch. Gespeicherte Wahl (localStorage) gewinnt.

const loadI18n = async (languages: string[], storedLng?: string) => {
  jest.resetModules();
  window.localStorage.clear();
  if (storedLng) {
    window.localStorage.setItem('i18nextLng', storedLng);
  }
  Object.defineProperty(window.navigator, 'languages', { value: languages, configurable: true });
  Object.defineProperty(window.navigator, 'language', { value: languages[0], configurable: true });

  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const i18n = require('../i18n').default as typeof import('../i18n').default;

  if (!i18n.isInitialized) {
    await new Promise<void>((resolve) => {
      i18n.on('initialized', () => resolve());
    });
  }

  return i18n;
};

describe('i18n-Spracherkennung beim ersten Laden (Regression)', () => {
  it('System "de-DE" → deutsch', async () => {
    const i18n = await loadI18n(['de-DE', 'de', 'en-US', 'en']);

    expect(i18n.language).toBe('de');
  });

  it('System "en-US" → englisch', async () => {
    const i18n = await loadI18n(['en-US', 'en']);

    expect(i18n.language).toBe('en');
  });

  it('System "ru-RU" (nicht in der Liste) → englisch', async () => {
    const i18n = await loadI18n(['ru-RU', 'ru', 'en-US', 'en']);

    expect(i18n.language).toBe('en');
  });

  it('System "fr-FR" (nicht in der Liste) → englisch', async () => {
    const i18n = await loadI18n(['fr-FR', 'fr']);

    expect(i18n.language).toBe('en');
  });

  it('Gespeicherte Wahl "de" gewinnt gegenüber englischem System', async () => {
    const i18n = await loadI18n(['en-US', 'en'], 'de');

    expect(i18n.language).toBe('de');
  });

  it('LanguageSwitcher-Wert passt zu einer Option (kein "de-DE")', async () => {
    const i18n = await loadI18n(['de-DE', 'de', 'en-US', 'en']);

    // Der <select> im LanguageSwitcher hat nur die Werte "de" und "en".
    expect(['de', 'en']).toContain(i18n.language);
  });
});
