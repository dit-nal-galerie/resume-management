// src/components/common/__tests__/ConsentBanner.test.tsx
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';

import ConsentBanner from '../ConsentBanner';
import { ConsentProvider } from '../../../shared/consent/ConsentContext';
import { CONSENT_STORAGE_KEY, saveConsent } from '../../../shared/consent/consent';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) => key, // Mock: gibt Schlüssel zurück
  }),
}));

// ConsentProvider (S-03) ruft die Consent-API auf; queries.ts nutzt import.meta
// und kann von Jest nicht geparst werden – daher hier gemockt.
jest.mock('../../../shared/api/queries', () => ({
  getMeConsent: jest.fn().mockResolvedValue({ auth: false }),
  saveMeConsent: jest.fn().mockResolvedValue(null),
  withdrawMeConsent: jest.fn().mockResolvedValue(null),
}));

const renderBanner = () =>
  render(
    <ConsentProvider>
      <ConsentBanner />
    </ConsentProvider>
  );

describe('ConsentBanner', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('zeigt den Banner ohne gespeicherte Einwilligung', () => {
    renderBanner();

    expect(screen.getByTestId('consent-banner')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'consent.acceptAll' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'consent.necessaryOnly' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'consent.settings' })).toBeInTheDocument();
  });

  it('rendert nicht, wenn bereits entschieden wurde', () => {
    saveConsent(false);

    renderBanner();

    expect(screen.queryByTestId('consent-banner')).not.toBeInTheDocument();
  });

  it('"Alle akzeptieren" speichert analytics=true und blendet den Banner aus', () => {
    renderBanner();

    fireEvent.click(screen.getByRole('button', { name: 'consent.acceptAll' }));

    expect(screen.queryByTestId('consent-banner')).not.toBeInTheDocument();
    const stored = JSON.parse(window.localStorage.getItem(CONSENT_STORAGE_KEY) ?? '{}');

    expect(stored.analytics).toBe(true);
  });

  it('"Nur notwendige" speichert analytics=false', () => {
    renderBanner();

    fireEvent.click(screen.getByRole('button', { name: 'consent.necessaryOnly' }));

    expect(screen.queryByTestId('consent-banner')).not.toBeInTheDocument();
    const stored = JSON.parse(window.localStorage.getItem(CONSENT_STORAGE_KEY) ?? '{}');

    expect(stored.analytics).toBe(false);
  });

  it('Einstellungen: Speichern überträgt den Analyse-Schalter', () => {
    renderBanner();

    fireEvent.click(screen.getByRole('button', { name: 'consent.settings' }));

    // Notwendig ist immer aktiv und deaktiviert
    const necessary = screen.getByRole('checkbox', { name: 'consent.necessary' });

    expect(necessary).toBeChecked();
    expect(necessary).toBeDisabled();

    const analytics = screen.getByRole('checkbox', { name: 'consent.analytics' });

    expect(analytics).not.toBeChecked();

    fireEvent.click(analytics);
    fireEvent.click(screen.getByRole('button', { name: 'consent.save' }));

    expect(screen.queryByTestId('consent-banner')).not.toBeInTheDocument();
    const stored = JSON.parse(window.localStorage.getItem(CONSENT_STORAGE_KEY) ?? '{}');

    expect(stored.analytics).toBe(true);
  });

  it('Einstellungen: Abbrechen speichert nichts', () => {
    renderBanner();

    fireEvent.click(screen.getByRole('button', { name: 'consent.settings' }));
    fireEvent.click(screen.getByRole('button', { name: 'common.cancel' }));

    // Banner noch da, keine Einwilligung gespeichert
    expect(screen.getByTestId('consent-banner')).toBeInTheDocument();
    expect(window.localStorage.getItem(CONSENT_STORAGE_KEY)).toBeNull();
  });
});
