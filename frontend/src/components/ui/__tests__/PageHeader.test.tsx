// src/components/ui/__tests__/PageHeader.test.tsx
// Logout failures remain visible on the current route; success navigates to login.

import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom';

import PageHeader from '../PageHeader';
import { PageId } from '../PageId';
import i18n from 'utils/i18n/i18n';
import { getUserAnredeAndName, getUserProfile, logout } from '../../../shared/api/queries';

jest.mock('../../../shared/api/queries', () => ({
  __esModule: true,
  getUserAnredeAndName: jest.fn(),
  getUserProfile: jest.fn(),
  logout: jest.fn(),
}));
jest.mock('../LanguageSwitcher', () => () => null);
jest.mock('../../AboutModal', () => ({ AboutModal: () => null }));

const mockLogout = logout as jest.Mock;
const mockGetUserAnredeAndName = getUserAnredeAndName as jest.Mock;

const LocationProbe = () => {
  const location = useLocation();
  const navigate = useNavigate();

  return (
    <>
      <div data-testid="location">{location.pathname}</div>
      <button onClick={() => navigate(-1)}>back</button>
    </>
  );
};

const HeaderWithLocation = () => {
  const location = useLocation();

  return <PageHeader key={location.pathname} pageTitle="Test" pageId={PageId.ResumeList} />;
};

const clients: QueryClient[] = [];

const renderHeader = (
  client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } },
  })
) => {
  clients.push(client);

  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/earlier', '/resumes']} initialIndex={1}>
        <Routes>
          <Route
            path="/login"
            element={
              <>
                <div data-testid="login-route" />
                <LocationProbe />
              </>
            }
          />
          <Route
            path="*"
            element={
              <>
                <HeaderWithLocation />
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
  // The greeting controls whether account actions exist; do not race its promise.
  await screen.findByText(/Test\s*-\s*Demo/);
  fireEvent.keyDown(screen.getByRole('button', { name: i18n.t('resumeList.menu') }), {
    key: 'ArrowDown',
  });

  // Hinweis: common.logout enthaelt in de einen abschliessenden "\n" - der
  // Accessible-Name wird normalisiert, deshalb per textContent suchen.
  const menuItems = await screen.findAllByRole('menuitem');
  const logoutItem = menuItems.find(
    (el) => (el.textContent ?? '').trim() === i18n.t('common.logout').trim()
  );

  expect(logoutItem).toBeDefined();
  fireEvent.click(logoutItem as HTMLElement);
};

describe('PageHeader Logout (H-25, ts:S9383)', () => {
  beforeAll(async () => {
    await i18n.changeLanguage('de');
  });

  beforeEach(() => {
    jest.clearAllMocks();
    mockGetUserAnredeAndName.mockResolvedValue({ name: 'Demo', anredeText: '' });
  });

  afterEach(() => {
    cleanup();
    clients.splice(0).forEach((client) => client.clear());
  });

  it('navigiert zum Login, wenn logout() aufloest', async () => {
    mockLogout.mockResolvedValue(undefined);

    renderHeader();
    await openLogoutMenu();

    expect(await screen.findByTestId('login-route')).toBeInTheDocument();
    await waitFor(() => expect(mockLogout).toHaveBeenCalledTimes(1));
  });

  it.each([
    ['profile.title.doctor', 'prefix', 'Dr. Demo'],
    ['profile.title.msc', 'suffix', 'Demo, M.Sc.'],
    ['profile.title.none', 'prefix', 'Demo'],
  ])('renders translated title %s in the greeting', async (titleKey, titlePosition, expected) => {
    mockGetUserAnredeAndName.mockResolvedValue({
      name: 'Demo',
      anredeText: '',
      titleKey,
      titlePosition,
    });
    renderHeader();
    expect(await screen.findByRole('heading', { name: `Test - ${expected}` })).toBeInTheDocument();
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

  it('opens the authenticated keyword editor with the saved literal values', async () => {
    jest.mocked(getUserProfile).mockResolvedValue({ keywords: 'react, menu' } as never);
    renderHeader();
    const user = userEvent.setup();

    await screen.findByText(/Test\s*-\s*Demo/);
    await user.click(screen.getByRole('button', { name: i18n.t('resumeList.menu') }));
    await user.click(screen.getByRole('menuitem', { name: i18n.t('profileKeywords.menu') }));
    expect(
      await screen.findByRole('dialog', { name: i18n.t('profileKeywords.title') })
    ).toBeVisible();
    const list = await screen.findByRole('list', { name: i18n.t('profileKeywords.label') });

    expect(within(list).getByText('react')).toBeVisible();
    expect(within(list).getByText('menu')).toBeVisible();
  });

  it('hides keywords without an authenticated session', async () => {
    mockGetUserAnredeAndName.mockRejectedValue(new Error('unauthorized'));
    renderHeader();
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: i18n.t('resumeList.menu') }));
    expect(screen.queryByRole('menuitem', { name: i18n.t('profileKeywords.menu') })).toBeNull();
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

  it('shows a failure without navigating when logout rejects and retries after back navigation', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);

    mockLogout.mockRejectedValue(new Error('network down'));

    const client = new QueryClient();

    client.setQueryData(['career', 1, 'education'], ['private']);
    renderHeader(client);
    await openLogoutMenu();
    expect(client.getQueryData(['career', 1, 'education'])).toBeUndefined();

    expect(await screen.findByRole('alert')).toHaveTextContent(i18n.t('login.logoutFailed'));
    expect(screen.getByTestId('location')).toHaveTextContent('/resumes');
    expect(screen.queryByTestId('login-route')).not.toBeInTheDocument();
    await waitFor(() => expect(warn).toHaveBeenCalledWith('Logout failed:', expect.any(Error)));
    await userEvent.click(screen.getByRole('button', { name: 'back' }));
    expect(screen.getByTestId('location')).toHaveTextContent('/earlier');
    expect(screen.getByRole('alert')).toHaveTextContent(i18n.t('login.logoutFailed'));
    mockLogout.mockResolvedValue(undefined);
    await userEvent.click(screen.getByRole('button', { name: i18n.t('login.retryLogout') }));
    expect(await screen.findByTestId('login-route')).toBeInTheDocument();
    expect(mockLogout).toHaveBeenCalledTimes(2);

    warn.mockRestore();
  });

  it('clears local private data without sending logout when secure coordination fails', async () => {
    const crypto = Object.getOwnPropertyDescriptor(globalThis, 'crypto');
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    const client = new QueryClient();
    let finishLogout: (() => void) | undefined;

    client.setQueryData(['career', 1, 'education'], ['private']);
    Object.defineProperty(globalThis, 'crypto', { configurable: true, value: undefined });
    try {
      renderHeader(client);
      await openLogoutMenu();
      expect(await screen.findByRole('alert')).toHaveTextContent(i18n.t('login.logoutFailed'));
      await waitFor(() => expect(warn).toHaveBeenCalledWith('Logout failed:', expect.any(Error)));
      expect(screen.getByTestId('location')).toHaveTextContent('/resumes');
      expect(screen.queryByTestId('login-route')).not.toBeInTheDocument();
      expect(mockLogout).not.toHaveBeenCalled();
      expect(client.getQueryData(['career', 1, 'education'])).toBeUndefined();
      if (crypto) Object.defineProperty(globalThis, 'crypto', crypto);
      mockLogout.mockReturnValueOnce(
        new Promise<void>((resolve) => {
          finishLogout = resolve;
        })
      );
      await userEvent.click(screen.getByRole('button', { name: i18n.t('login.retryLogout') }));
      await waitFor(() => expect(mockLogout).toHaveBeenCalledTimes(1));
      expect(screen.getByRole('alert')).toHaveTextContent(i18n.t('login.logoutFailed'));
      expect(screen.getByRole('button', { name: i18n.t('login.retryLogout') })).toBeDisabled();
      await act(async () => finishLogout?.());
      expect(await screen.findByTestId('login-route')).toBeInTheDocument();
      expect(mockLogout).toHaveBeenCalledTimes(1);
    } finally {
      await act(async () => finishLogout?.());
      if (crypto) Object.defineProperty(globalThis, 'crypto', crypto);
      warn.mockRestore();
    }
  });

  it('does not send logout when both session transports are unavailable', async () => {
    const storage = jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('storage blocked');
    });
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);

    try {
      expect(globalThis.crypto).toBeDefined();
      renderHeader();
      await openLogoutMenu();
      await waitFor(() => expect(warn).toHaveBeenCalledWith('Logout failed:', expect.any(Error)));
      expect(mockLogout).not.toHaveBeenCalled();
      expect(screen.getByTestId('location')).toHaveTextContent('/resumes');
      expect(await screen.findByRole('alert')).toHaveTextContent(i18n.t('login.logoutFailed'));
      storage.mockRestore();
      mockLogout.mockResolvedValue(undefined);
      fireEvent.click(screen.getByRole('button', { name: i18n.t('login.retryLogout') }));
      expect(await screen.findByTestId('login-route')).toBeInTheDocument();
      expect(mockLogout).toHaveBeenCalledTimes(1);
    } finally {
      storage.mockRestore();
      warn.mockRestore();
    }
  });
});
