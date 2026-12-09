// src/components/ui/__tests__/PageHeader.test.tsx
// H-25 (Sonar ts:S9383): handleLogout() liess das logout()-Promise unbehandelt.
// Auch wenn logout() ablehnt, muss zum Login navigiert werden (kein unhandled
// rejection) - der Fehler wird dabei abgefangen und geloggt.

import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';

import PageHeader from '../PageHeader';
import { PageId } from '../PageId';
import i18n from 'utils/i18n/i18n';
import { getUserAnredeAndName, logout } from '../../../shared/api/queries';

jest.mock('../../../shared/api/queries', () => ({
  __esModule: true,
  getUserAnredeAndName: jest.fn(),
  logout: jest.fn(),
}));

const mockLogout = logout as jest.Mock;
const mockGetUserAnredeAndName = getUserAnredeAndName as jest.Mock;

const LocationProbe = () => {
  const location = useLocation();

  return <div data-testid="location">{location.pathname}</div>;
};

const renderHeader = () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });

  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/resumes']}>
        <Routes>
          <Route path="/login" element={<div data-testid="login-route" />} />
          <Route
            path="*"
            element={
              <>
                <PageHeader pageTitle="Test" pageId={PageId.ResumeList} />
                <LocationProbe />
              </>
            }
          />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );
};

const openLogoutMenu = async () => {
  const user = userEvent.setup();

  await user.click(await screen.findByRole('button', { name: i18n.t('resumeList.menu') }));

  // Hinweis: common.logout enthaelt in de einen abschliessenden "\n" - der
  // Accessible-Name wird normalisiert, deshalb per textContent suchen.
  const menuItems = await screen.findAllByRole('menuitem');
  const logoutItem = menuItems.find(
    (el) => (el.textContent ?? '').trim() === i18n.t('common.logout').trim()
  );

  expect(logoutItem).toBeDefined();
  await user.click(logoutItem as HTMLElement);
};

describe('PageHeader Logout (H-25, ts:S9383)', () => {
  beforeAll(async () => {
    await i18n.changeLanguage('de');
  });

  beforeEach(() => {
    jest.clearAllMocks();
    mockGetUserAnredeAndName.mockResolvedValue({ name: 'Demo', anredeText: '' });
  });

  it('navigiert zum Login, wenn logout() aufloest', async () => {
    mockLogout.mockResolvedValue(undefined);

    renderHeader();
    await openLogoutMenu();

    expect(await screen.findByTestId('login-route')).toBeInTheDocument();
    await waitFor(() => expect(mockLogout).toHaveBeenCalledTimes(1));
  });

  it('faengt ein ablehnendes logout()-Promise ab und navigiert trotzdem', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);

    mockLogout.mockRejectedValue(new Error('network down'));

    renderHeader();
    await openLogoutMenu();

    // Kein unhandled rejection: der Catch laeuft und es wird navigiert.
    expect(await screen.findByTestId('login-route')).toBeInTheDocument();
    await waitFor(() => expect(warn).toHaveBeenCalledWith('Logout failed:', expect.any(Error)));

    warn.mockRestore();
  });
});
