import de from '../../../utils/i18n/locales/de/translation.json';
import en from '../../../utils/i18n/locales/en/translation.json';

it.each([de, en])('provides warnings and journal labels in each locale', (locale) => {
  for (const key of ['rejected', 'conflict', 'unknown', 'session', 'partial', 'entryId'] as const)
    expect(locale.careerDraft[key]).toBeTruthy();
  for (const key of ['create', 'update', 'delete', 'upload', 'reorder'] as const)
    expect(locale.careerDraft.operations[key]).toBeTruthy();
});
