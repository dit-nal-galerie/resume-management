import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import LanguageDetector from 'i18next-browser-languagedetector';

import translationDE from './locales/de/translation.json';
import translationEN from './locales/en/translation.json';
import { SUPPORTED_LANGUAGES } from './languages';

// the translations
const resources = {
  de: {
    translation: translationDE,
  },
  en: {
    translation: translationEN,
  },
};

// Nur "de" und "en" sind erlaubt (SINGLE SOURCE: utils/i18n/languages.ts);
// alles andere faellt auf Englisch zurueck (Regression: "Beim ersten Laden
// wird die Seite als Englisch erkannt").
const supportedLngs: string[] = [...SUPPORTED_LANGUAGES];

// <html lang> mit der aktiven Sprache synchron halten (WCAG 3.1.1) — der
// statische Wert aus index.html wird beim Init und bei jedem Wechsel ueberschrieben.
const syncDocumentLang = (lng: string) => {
  if (typeof document !== 'undefined' && lng) {
    document.documentElement.lang = lng;
  }
};

i18n.on('languageChanged', syncDocumentLang);

i18n
  // detect user language
  .use(LanguageDetector)
  // pass the i18n instance to react-i18next
  .use(initReactI18next)
  // init i18next
  .init({
    resources,
    supportedLngs,
    fallbackLng: 'en',
    debug: process.env.NODE_ENV === 'development',
    interpolation: {
      escapeValue: false, // not needed for react as it escapes by default
    },
    detection: {
      order: ['localStorage', 'navigator'],
      caches: ['localStorage'],
    },
  });

// Initiales <html lang>-Attribut (languageChanged deckt auch den Init ab,
// dieser Aufruf sichert den Startzustand ab).
syncDocumentLang(i18n.language);

export default i18n;
