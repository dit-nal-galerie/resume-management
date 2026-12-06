// src/components/analytics/__tests__/ConsentSection.test.tsx
// S-03: Einwilligungs-Status + Widerruf (kommt mit L-16 unter /stats).
import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import ConsentSection from '../ConsentSection';
import { ConsentProvider } from '../../../shared/consent/ConsentContext';
import { CONSENT_STORAGE_KEY } from '../../../shared/consent/consent';
import { getMeConsent, withdrawMeConsent } from '../../../shared/api/queries';
import i18n from 'utils/i18n/i18n';

jest.mock('../../../shared/api/queries', () => ({
  getMeConsent: jest.fn(),
  saveMeConsent: jest.fn(),
  withdrawMeConsent: jest.fn(),
}));

const mockGet = getMeConsent as jest.Mock;
const mockWithdraw = withdrawMeConsent as jest.Mock;

const seedLocal = (analytics: boolean) => {
  window.localStorage.setItem(
    CONSENT_STORAGE_KEY,
    JSON.stringify({ necessary: true, analytics, ts: 1, version: 1 })
  );
};

const renderSection = () =>
  render(
    <ConsentProvider>
      <ConsentSection />
    </ConsentProvider>
  );

describe('ConsentSection (S-03)', () => {
  beforeAll(async () => {
    await i18n.changeLanguage('de');
  });

  beforeEach(() => {
    window.localStorage.clear();
    jest.clearAllMocks();
    mockGet.mockResolvedValue({ auth: false });
    mockWithdraw.mockResolvedValue({ success: true, consent: null });
  });

  it('zeigt den Status ohne Einwilligung und keinen Widerruf-Button', async () => {
    renderSection();

    expect(await screen.findByTestId('consent-status')).toHaveTextContent(
      'Keine Einwilligung gespeichert'
    );
    expect(screen.queryByTestId('consent-withdraw')).not.toBeInTheDocument();
  });

  it('zeigt "Analyse erlaubt" und den Widerruf-Button bei gespeicherter Einwilligung', async () => {
    seedLocal(true);

    renderSection();

    expect(await screen.findByTestId('consent-status')).toHaveTextContent(
      'Analyse-Cookies sind erlaubt'
    );
    expect(await screen.findByTestId('consent-withdraw')).toBeInTheDocument();
  });

  it('Widerruf löscht lokal und sendet an den Server', async () => {
    seedLocal(true);

    renderSection();

    await userEvent.click(await screen.findByTestId('consent-withdraw'));

    expect(await screen.findByTestId('consent-withdraw-success')).toBeInTheDocument();
    await waitFor(() => expect(mockWithdraw).toHaveBeenCalled());
    expect(window.localStorage.getItem(CONSENT_STORAGE_KEY)).toBeNull();
    // Kein Button mehr, da keine Einwilligung vorhanden ist
    expect(screen.queryByTestId('consent-withdraw')).not.toBeInTheDocument();
  });

  it('zeigt eine Fehlermeldung, wenn der Serveraufruf fehlschlägt', async () => {
    seedLocal(true);
    mockWithdraw.mockRejectedValue(new Error('network'));

    renderSection();

    await userEvent.click(await screen.findByTestId('consent-withdraw'));

    expect(await screen.findByTestId('consent-withdraw-error')).toBeInTheDocument();
    // Lokal wurde trotzdem gesperrt -> Analyse stoppt sofort
    expect(window.localStorage.getItem(CONSENT_STORAGE_KEY)).toBeNull();
  });
});
