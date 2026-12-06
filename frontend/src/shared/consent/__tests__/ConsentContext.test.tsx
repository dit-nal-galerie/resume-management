// src/shared/consent/__tests__/ConsentContext.test.tsx
// S-03: Abgleich localStorage <-> Server (user_consent).
import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { ConsentProvider, useConsent } from '../ConsentContext';
import { CONSENT_STORAGE_KEY } from '../consent';
import { getMeConsent, saveMeConsent, withdrawMeConsent } from '../../api/queries';

jest.mock('../../api/queries', () => ({
  getMeConsent: jest.fn(),
  saveMeConsent: jest.fn(),
  withdrawMeConsent: jest.fn(),
}));

const mockGet = getMeConsent as jest.Mock;
const mockSave = saveMeConsent as jest.Mock;
const mockWithdraw = withdrawMeConsent as jest.Mock;

const seedLocal = (analytics: boolean) => {
  window.localStorage.setItem(
    CONSENT_STORAGE_KEY,
    JSON.stringify({ necessary: true, analytics, ts: 1, version: 1 })
  );
};

const readLocal = (): { analytics?: boolean } | null => {
  const raw = window.localStorage.getItem(CONSENT_STORAGE_KEY);

  return raw ? JSON.parse(raw) : null;
};

const Probe: React.FC = () => {
  const { decided, consent, acceptAll, withdraw, syncWithServer } = useConsent();

  return (
    <div>
      <span data-testid="decided">{String(decided)}</span>
      <span data-testid="analytics">{consent ? String(consent.analytics) : 'null'}</span>
      <button type="button" onClick={acceptAll}>
        accept
      </button>
      <button type="button" onClick={() => void withdraw()}>
        withdraw
      </button>
      <button type="button" onClick={() => void syncWithServer()}>
        sync
      </button>
    </div>
  );
};

const renderProvider = () =>
  render(
    <ConsentProvider>
      <Probe />
    </ConsentProvider>
  );

describe('ConsentContext – Server-Sync (S-03)', () => {
  beforeEach(() => {
    window.localStorage.clear();
    jest.clearAllMocks();
    mockGet.mockResolvedValue({ auth: false });
    mockSave.mockResolvedValue(null);
    mockWithdraw.mockResolvedValue(null);
  });

  it('übernimmt die Serverentscheidung in den localStorage', async () => {
    seedLocal(false);
    mockGet.mockResolvedValue({
      auth: true,
      consent: {
        necessary: true,
        analytics: true,
        decidedAt: '2026-12-05 10:00:00',
        withdrawnAt: null,
        version: 1,
      },
    });

    renderProvider();

    await waitFor(() => expect(screen.getByTestId('analytics')).toHaveTextContent('true'));
    expect(readLocal()?.analytics).toBe(true);
  });

  it('löscht die lokale Einwilligung, wenn der Server sie widerrufen hat', async () => {
    seedLocal(true);
    mockGet.mockResolvedValue({
      auth: true,
      consent: {
        necessary: true,
        analytics: false,
        decidedAt: '2026-12-05 10:00:00',
        withdrawnAt: '2026-12-05 11:00:00',
        version: 1,
      },
    });

    renderProvider();

    await waitFor(() => expect(screen.getByTestId('decided')).toHaveTextContent('false'));
    expect(window.localStorage.getItem(CONSENT_STORAGE_KEY)).toBeNull();
  });

  it('lädt eine rein lokale Entscheidung hoch, wenn der Server noch nichts hat', async () => {
    seedLocal(true);
    mockGet.mockResolvedValue({ auth: true, consent: null });

    renderProvider();

    await waitFor(() => expect(mockSave).toHaveBeenCalledWith(true, 1));
  });

  it('bleibt lokal, wenn der Nutzer nicht eingeloggt ist', async () => {
    seedLocal(false);
    mockGet.mockResolvedValue({ auth: false });

    renderProvider();

    await waitFor(() => expect(mockGet).toHaveBeenCalled());
    expect(mockSave).not.toHaveBeenCalled();
    expect(readLocal()?.analytics).toBe(false);
  });

  it('spielt eine neue Entscheidung an den Server', async () => {
    renderProvider();

    await waitFor(() => expect(mockGet).toHaveBeenCalled());
    await userEvent.click(screen.getByText('accept'));

    await waitFor(() => expect(mockSave).toHaveBeenCalledWith(true, 1));
    expect(screen.getByTestId('analytics')).toHaveTextContent('true');
  });

  it('Widerruf löscht lokal und sendet den Widerruf an den Server', async () => {
    seedLocal(true);

    renderProvider();

    await waitFor(() => expect(mockGet).toHaveBeenCalled());
    await userEvent.click(screen.getByText('withdraw'));

    await waitFor(() => expect(mockWithdraw).toHaveBeenCalled());
    await waitFor(() => expect(screen.getByTestId('decided')).toHaveTextContent('false'));
    expect(window.localStorage.getItem(CONSENT_STORAGE_KEY)).toBeNull();
  });
});
