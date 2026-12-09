// src/components/ui/__tests__/LanguageSwitcher.test.tsx
// H-25 (Sonar tssecurity:S8475, Browser Storage Poisoning): Der Wert aus dem
// Change-Event bzw. aus localStorage wird nur nach Whitelist-Check ("de"/"en")
// uebernommen - fremde Werte werden ignoriert und landen nicht in i18next
// und nicht in localStorage.

import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';

import LanguageSwitcher from '../LanguageSwitcher';
import i18n from 'utils/i18n/i18n';
import { isSupportedLanguage } from 'utils/i18n/languages';

describe('LanguageSwitcher (H-25, tssecurity:S8475)', () => {
  beforeAll(async () => {
    await i18n.changeLanguage('de');
  });

  beforeEach(async () => {
    await i18n.changeLanguage('de');
    window.localStorage.clear();
  });

  it('wechselt gueltige Sprachen und speichert den bekannten Wert', () => {
    render(<LanguageSwitcher />);

    const select = screen.getByLabelText('Select language') as HTMLSelectElement;

    fireEvent.change(select, { target: { value: 'en' } });

    expect(i18n.language).toBe('en');
    expect(window.localStorage.getItem('i18nextLng')).toBe('en');
  });

  it('ignoriert fremde Werte und vergiftet localStorage nicht', () => {
    window.localStorage.setItem('i18nextLng', 'de');

    render(<LanguageSwitcher />);

    const select = screen.getByLabelText('Select language');

    fireEvent.change(select, { target: { value: 'xx-evil' } });

    // Weder die aktive Sprache noch der gespeicherte Wert aendern sich.
    expect(i18n.language).toBe('de');
    expect(window.localStorage.getItem('i18nextLng')).toBe('de');
  });

  it('isSupportedLanguage laesst nur de und en zu', () => {
    expect(isSupportedLanguage('de')).toBe(true);
    expect(isSupportedLanguage('en')).toBe(true);
    expect(isSupportedLanguage('de-DE')).toBe(false);
    expect(isSupportedLanguage('xx')).toBe(false);
    expect(isSupportedLanguage('')).toBe(false);
    expect(isSupportedLanguage(null)).toBe(false);
    expect(isSupportedLanguage(42)).toBe(false);
  });
});
