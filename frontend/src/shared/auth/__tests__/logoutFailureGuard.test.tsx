import React from 'react';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, useLocation } from 'react-router-dom';
import i18n from 'utils/i18n/i18n';
import PageHeader from '../../../components/ui/PageHeader';
import { PageId } from '../../../components/ui/PageId';
import { useCareer } from '../../../components/career/useCareer';
import { listCareer } from '../../../components/career/careerData';
import { getUserAnredeAndName, getUserProfile, logout } from '../../api/queries';
import ProtectedSession from '../ProtectedSession';
import { useLogoutAction } from '../useLogoutAction';

jest.mock('../../api/queries', () => ({
  getUserAnredeAndName: jest.fn(),
  getUserProfile: jest.fn(),
  logout: jest.fn(),
}));
jest.mock('../../../components/career/careerData', () => ({ listCareer: jest.fn() }));

function PrivatePage() {
  const { query } = useCareer('education');

  return <div>{query.data?.map((entry) => entry.institution).join(',')}</div>;
}

function LogoutPage() {
  const { performLogout } = useLogoutAction();
  const location = useLocation();

  return (
    <>
      <div data-testid="route">{location.pathname}</div>
      <button onClick={() => void performLogout()}>logout</button>
      <ProtectedSession>
        <div>private content</div>
      </ProtectedSession>
    </>
  );
}

it('keeps old private data hidden until /me has reverified after a failed logout', async () => {
  let resolveProfile!: (profile: object) => void;
  const profile = getUserProfile as jest.Mock;
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);

  await i18n.changeLanguage('de');
  (getUserAnredeAndName as jest.Mock).mockResolvedValue({ name: 'User', anredeText: '' });
  profile.mockResolvedValueOnce({ loginid: 1 }).mockReturnValueOnce(
    new Promise((resolve) => {
      resolveProfile = resolve;
    })
  );
  (listCareer as jest.Mock).mockResolvedValue([{ institution: 'Private school' }]);
  (logout as jest.Mock).mockRejectedValue(new Error('network down'));
  try {
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/career']}>
          <PageHeader pageTitle="Career" pageId={PageId.Career} />
          <ProtectedSession>
            <PrivatePage />
          </ProtectedSession>
        </MemoryRouter>
      </QueryClientProvider>
    );
    await screen.findByText('Private school');
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: i18n.t('resumeList.menu') }));
    await user.click(await screen.findByRole('menuitem', { name: /ausloggen/i }));
    await waitFor(() => expect(profile).toHaveBeenCalledTimes(2));
    expect(screen.queryByText('Private school')).not.toBeInTheDocument();
    expect(client.getQueryData(['career', 1, 'education'])).toBeUndefined();
    expect(screen.getByRole('alert')).toHaveTextContent(i18n.t('login.logoutFailed'));
    await act(async () => resolveProfile({ loginid: 1 }));
    await screen.findByText('Private school');
    expect(screen.getByRole('alert')).toHaveTextContent(i18n.t('login.logoutFailed'));
  } finally {
    cleanup();
    client.clear();
    warn.mockRestore();
  }
});

it('clears private data and navigates to login after local logout succeeds', async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });

  (getUserProfile as jest.Mock).mockReset().mockResolvedValue({ loginid: 1 });
  (logout as jest.Mock).mockReset().mockResolvedValue(undefined);
  client.setQueryData(['private'], 'secret');
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/career']}>
        <LogoutPage />
      </MemoryRouter>
    </QueryClientProvider>
  );
  await screen.findByText('private content');
  await userEvent.click(screen.getByRole('button', { name: 'logout' }));
  await waitFor(() => expect(screen.getByTestId('route')).toHaveTextContent('/login'));
  expect(logout).toHaveBeenCalledTimes(1);
  expect(client.getQueryData(['private'])).toBeUndefined();
  client.clear();
});
