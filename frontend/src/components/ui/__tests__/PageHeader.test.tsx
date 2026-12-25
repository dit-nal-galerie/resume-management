// src/components/ui/__tests__/PageHeader.test.tsx
// H-25 (Sonar ts:S9383): handleLogout() liess das logout()-Promise unbehandelt.
// Auch wenn logout() ablehnt, muss zum Login navigiert werden (kein unhandled
// rejection) - der Fehler wird dabei abgefangen und geloggt.

import React from 'react';
import { act, render, screen, waitFor } from '@testing-library/react';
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

const renderHeader = (
  client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
) => {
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

  it('places career after new application in keyboard menu order', async () => {
    renderHeader();
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: i18n.t('resumeList.menu') }));
    const items = await screen.findAllByRole('menuitem');
    const names = items.map((item) => item.textContent?.trim());

    expect(names.indexOf(i18n.t('career.title'))).toBe(
      names.indexOf(i18n.t('resumeList.newResume')) + 1
    );
  });

  it('keeps authenticated navigation when the greeting request fails', async () => {
    mockGetUserAnredeAndName.mockRejectedValue(new Error('greeting unavailable'));
    const client = new QueryClient();

    renderHeader(client);
    act(() => client.setQueryData(['verifiedSessionIdentity'], 1));
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: i18n.t('resumeList.menu') }));
    expect(await screen.findByRole('menuitem', { name: i18n.t('career.title') })).toBeVisible();
    expect(screen.getByRole('menuitem', { name: i18n.t('resumeList.newResume') })).toBeVisible();
    expect(screen.getByRole('menuitem', { name: i18n.t('resumeList.editProfile') })).toBeVisible();
  });

  it('faengt ein ablehnendes logout()-Promise ab und navigiert trotzdem', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);

    mockLogout.mockRejectedValue(new Error('network down'));

    const client = new QueryClient();

    client.setQueryData(['career', 1, 'education'], ['private']);
    renderHeader(client);
    await openLogoutMenu();
    expect(client.getQueryData(['career', 1, 'education'])).toBeUndefined();

    // Kein unhandled rejection: der Catch laeuft und es wird navigiert.
    expect(await screen.findByTestId('login-route')).toBeInTheDocument();
    await waitFor(() => expect(warn).toHaveBeenCalledWith('Logout failed:', expect.any(Error)));

    warn.mockRestore();
  });
});
