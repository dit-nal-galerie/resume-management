import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import i18n from 'utils/i18n/i18n';
import { getUserAnredeAndName, login, logout } from '../../api/queries';
import { PageId } from '../../../components/ui/PageId';

jest.mock('../../api/queries', () => ({
  login: jest.fn(),
  logout: jest.fn(),
  getUserAnredeAndName: jest.fn(),
}));
jest.mock('../../consent/ConsentContext', () => ({
  useConsent: () => ({ syncWithServer: jest.fn() }),
}));

const originalChannel = Object.getOwnPropertyDescriptor(globalThis, 'BroadcastChannel');
const originalCrypto = Object.getOwnPropertyDescriptor(globalThis, 'crypto');
const originalLocks = Object.getOwnPropertyDescriptor(navigator, 'locks');
const post = jest.fn(() => {
  throw new Error('channel blocked');
});
let Login: typeof import('../../../components/login/Login').default;
let PageHeader: typeof import('../../../components/ui/PageHeader').default;
let released = 0;
let id = 0;

beforeAll(async () => {
  class FakeChannel {
    onmessage = null;
    postMessage = post;
  }
  Object.defineProperty(globalThis, 'BroadcastChannel', { configurable: true, value: FakeChannel });
  Object.defineProperty(globalThis, 'crypto', {
    configurable: true,
    value: { randomUUID: () => `auth-test-${++id}` },
  });
  Object.defineProperty(navigator, 'locks', {
    configurable: true,
    value: {
      request: (_name: string, callback: (lock: object) => Promise<void>) =>
        Promise.resolve(callback({})).finally(() => {
          released++;
        }),
    },
  });
  Login = (await import('../../../components/login/Login')).default;
  PageHeader = (await import('../../../components/ui/PageHeader')).default;
  await i18n.changeLanguage('de');
});

afterAll(() => {
  if (originalChannel) Object.defineProperty(globalThis, 'BroadcastChannel', originalChannel);
  else delete (globalThis as { BroadcastChannel?: typeof BroadcastChannel }).BroadcastChannel;
  if (originalCrypto) Object.defineProperty(globalThis, 'crypto', originalCrypto);
  if (originalLocks) Object.defineProperty(navigator, 'locks', originalLocks);
  else delete (navigator as { locks?: LockManager }).locks;
});

it('does not call login or logout and releases each lock when both transports throw', async () => {
  const storage = jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new Error('storage blocked');
  });
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  const greeting = getUserAnredeAndName as jest.Mock;

  greeting.mockRejectedValue(new Error('not signed in'));
  try {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          <Login />
        </MemoryRouter>
      </QueryClientProvider>
    );
    fireEvent.change(await screen.findByLabelText(/benutzername/i), { target: { value: 'user2' } });
    fireEvent.change(screen.getByLabelText(/^passwort$/i), { target: { value: 'password' } });
    fireEvent.click(screen.getByRole('button', { name: /anmelden/i }));
    expect(await screen.findByText(i18n.t('login.coordinationFailed'))).toBeInTheDocument();
    await waitFor(() => expect(released).toBe(1));
    expect(login).not.toHaveBeenCalled();
    cleanup();
    greeting.mockResolvedValue({ name: 'User', anredeText: '' });
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          <PageHeader pageTitle="Career" pageId={PageId.Career} />
        </MemoryRouter>
      </QueryClientProvider>
    );
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: i18n.t('resumeList.menu') }));
    await user.click(await screen.findByRole('menuitem', { name: /ausloggen/i }));
    await waitFor(() => expect(released).toBe(2));
    expect(logout).not.toHaveBeenCalled();
    expect(post).toHaveBeenCalled();
  } finally {
    storage.mockRestore();
    warn.mockRestore();
  }
});
