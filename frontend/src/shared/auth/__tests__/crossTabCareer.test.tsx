import React from 'react';
import { act, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import ProtectedSession from '../ProtectedSession';
import { useCareer } from '../../../components/career/useCareer';
import { getUserProfile } from '../../api/queries';
import { listCareer, saveCareer } from '../../../components/career/careerData';
import { ApiError } from '../../api/apiRequest';
import {
  beginSessionChange,
  emergencySessionPending,
  recoverAbandonedSessionChanges,
} from '../sessionChanges';

jest.mock('../../api/queries', () => ({ getUserProfile: jest.fn() }));
jest.mock('../../../components/career/careerData', () => ({
  listCareer: jest.fn(),
  saveCareer: jest.fn(),
}));

function Page() {
  const { query, mutation } = useCareer('education');

  return (
    <>
      <div>{query.data?.map((e) => e.institution).join(',') ?? 'waiting'}</div>
      <button
        onClick={() => mutation.mutate({ values: { start_date: '2020-01-01', end_date: null } })}
      >
        save
      </button>
    </>
  );
}

function remote(phase: 'start' | 'end') {
  window.dispatchEvent(
    new StorageEvent('storage', {
      key: 'resume-session-change',
      newValue: JSON.stringify({ id: 'tab-b-login', nonce: `test-${phase}`, phase }),
    })
  );
}

it('hides old data on another tab session change and discards an in-flight response', async () => {
  let resolve!: (entries: object[]) => void;
  const list = listCareer as jest.Mock;
  const profile = getUserProfile as jest.Mock;
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });

  profile.mockReset().mockResolvedValueOnce({ loginid: 1 }).mockResolvedValueOnce({ loginid: 2 });
  list
    .mockReset()
    .mockReturnValueOnce(
      new Promise((done) => {
        resolve = done;
      })
    )
    .mockResolvedValueOnce([{ institution: 'Account B' }]);
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/career']}>
        <ProtectedSession>
          <Page />
        </ProtectedSession>
      </MemoryRouter>
    </QueryClientProvider>
  );
  await waitFor(() => expect(list).toHaveBeenCalledTimes(1));
  act(() => remote('start'));
  expect(screen.queryByText('Account A')).not.toBeInTheDocument();
  await act(async () => resolve([{ institution: 'Account A' }]));
  expect(client.getQueryData(['career', 1, 'education'])).toBeUndefined();
  act(() => remote('end'));
  expect(await screen.findByText('Account B')).toBeInTheDocument();
  expect(list.mock.calls[0][1]).toBe(1);
  expect(list.mock.calls[1][1]).toBe(2);
});

it('recovers an abandoned lock after a new profile check, without replaying the old mutation', async () => {
  let alive = true;
  let resolveProfile!: (value: object) => void;
  let resolveMutation!: () => void;
  const locks = {
    request: jest.fn((_name, _options, callback) => Promise.resolve(callback(alive ? null : {}))),
  };
  const previous = Object.getOwnPropertyDescriptor(navigator, 'locks');

  Object.defineProperty(navigator, 'locks', { configurable: true, value: locks });
  const profile = getUserProfile as jest.Mock;
  const list = listCareer as jest.Mock;
  const save = saveCareer as jest.Mock;
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });

  profile
    .mockReset()
    .mockResolvedValueOnce({ loginid: 1 })
    .mockReturnValueOnce(
      new Promise((done) => {
        resolveProfile = done;
      })
    );
  list
    .mockReset()
    .mockResolvedValueOnce([{ institution: 'Account A' }])
    .mockResolvedValueOnce([{ institution: 'Account B' }]);
  save.mockReset().mockReturnValueOnce(
    new Promise<void>((done) => {
      resolveMutation = done;
    })
  );
  const view = render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/career']}>
        <ProtectedSession>
          <Page />
        </ProtectedSession>
      </MemoryRouter>
    </QueryClientProvider>
  );

  await screen.findByText('Account A');
  act(() => screen.getByText('save').click());
  await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
  const signal = (phase: string, nonce: string) =>
    window.dispatchEvent(
      new StorageEvent('storage', {
        key: 'resume-session-change',
        newValue: JSON.stringify({ id: 'abandoned-1', nonce, phase, locked: true }),
      })
    );

  act(() => signal('start', 'abandoned-start'));
  expect(screen.queryByText('Account A')).not.toBeInTheDocument();
  await act(async () => {
    window.dispatchEvent(new Event('focus'));
  });
  expect(profile).toHaveBeenCalledTimes(1);
  alive = false;
  await act(async () => {
    await recoverAbandonedSessionChanges();
  });
  await waitFor(() => expect(profile).toHaveBeenCalledTimes(2));
  expect(screen.queryByText('Account A')).not.toBeInTheDocument();
  expect(screen.queryByText('Account B')).not.toBeInTheDocument();
  await act(async () => resolveMutation());
  expect(save).toHaveBeenCalledTimes(1);
  await act(async () => resolveProfile({ loginid: 2 }));
  await screen.findByText('Account B');
  act(() => signal('end', 'abandoned-late-end'));
  expect(screen.getByText('Account B')).toBeInTheDocument();
  expect(profile).toHaveBeenCalledTimes(2);
  expect(client.getQueryData(['career', 1, 'education'])).toBeUndefined();
  view.unmount();
  if (previous) Object.defineProperty(navigator, 'locks', previous);
  else delete (navigator as { locks?: LockManager }).locks;
});

it('rejects mismatched responses without a focus recheck', async () => {
  const list = listCareer as jest.Mock;
  const profile = getUserProfile as jest.Mock;
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });

  profile.mockReset().mockResolvedValueOnce({ loginid: 1 }).mockResolvedValue({ loginid: 2 });
  list
    .mockReset()
    .mockRejectedValueOnce(new ApiError(409, 'backend.error.auth.identityChanged'))
    .mockResolvedValue([{ institution: 'Account B' }]);
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/career']}>
        <ProtectedSession>
          <Page />
        </ProtectedSession>
      </MemoryRouter>
    </QueryClientProvider>
  );
  expect(await screen.findByText('Account B')).toBeInTheDocument();
  expect(list.mock.calls[0][1]).toBe(1);
  expect(client.getQueryData(['career', 1, 'education'])).toBeUndefined();
  act(() => window.dispatchEvent(new Event('focus')));
  expect(profile).toHaveBeenCalledTimes(2);
});

it('fails closed when storage and BroadcastChannel are unavailable', async () => {
  const write = jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new Error('storage blocked');
  });

  await expect(beginSessionChange()).rejects.toThrow('Secure session coordination unavailable');
  expect(emergencySessionPending()).toBe(true);
  write.mockRestore();
});
