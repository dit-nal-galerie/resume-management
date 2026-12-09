// src/utils/i18n/languages.ts
// Sprachen, die die App anbietet. EINZIGE Quelle fuer
// - die i18n-Init (supportedLngs / fallback) und
// - das Speichern der Wahl in localStorage (H-25, tssecurity:S8475:
//   Browser Storage Poisoning - fremde Werte werden nie uebernommen).

export const SUPPORTED_LANGUAGES = ['de', 'en'] as const;

export type SupportedLanguage = (typeof SUPPORTED_LANGUAGES)[number];

/** Whitelist-Check: nur "de" und "en" gelten als gueltige Sprache. */
export const isSupportedLanguage = (value: unknown): value is SupportedLanguage =>
  typeof value === 'string' && (SUPPORTED_LANGUAGES as readonly string[]).includes(value);
