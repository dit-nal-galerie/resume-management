import de from '../locales/de/translation.json';
import en from '../locales/en/translation.json';

describe.each([
  ['German', de],
  ['English', en],
])('%s backend error translations', (_language, translations) => {
  it('provides messages for career and session errors', () => {
    const { conflict, notFound, validation, auth } = translations.backend.error;
    const messages = [
      conflict.staleCareerFiles,
      conflict.sessionChanged,
      notFound.careerFileNotFound,
      notFound.careerEntryNotFound,
      notFound.biographyEntryNotFound,
      validation.invalidCareerFiles,
      validation.invalidBiographyEntry,
      validation.invalidId,
      auth.identityChanged,
    ];

    messages.forEach((message) => expect(message.trim().length).toBeGreaterThan(0));
  });
});
