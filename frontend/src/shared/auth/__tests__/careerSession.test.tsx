import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, useNavigate } from 'react-router-dom';
import ProtectedSession from '../ProtectedSession';
import { getUserProfile } from '../../api/queries';
import { useSessionIdentity } from '../sessionIdentity';

jest.mock('../../api/queries', () => ({ getUserProfile: jest.fn() }));

function Contents() {
  const identity = useSessionIdentity();
  const navigate = useNavigate();

  return (
    <>
      <div>identity:{identity}</div>
      <button onClick={() => navigate('/career?next=1')}>next</button>
    </>
  );
}

it('rechecks identity and clears private data before rendering another account', async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });

  (getUserProfile as jest.Mock).mockResolvedValueOnce({ loginid: 1 }).mockResolvedValueOnce({
    loginid: 2,
  });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/career']}>
        <ProtectedSession>
          <Contents />
        </ProtectedSession>
      </MemoryRouter>
    </QueryClientProvider>
  );
  await screen.findByText('identity:1');
  client.setQueryData(['career', 1, 'education'], ['private']);
  fireEvent.click(screen.getByText('next'));
  await screen.findByText('identity:2');
  expect(client.getQueryData(['career', 1, 'education'])).toBeUndefined();
});

it('does not render a protected career page when identity is missing', async () => {
  (getUserProfile as jest.Mock).mockResolvedValueOnce({});
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={['/career']}>
        <ProtectedSession>
          <Contents />
        </ProtectedSession>
      </MemoryRouter>
    </QueryClientProvider>
  );
  expect(await screen.findByRole('alert')).toBeInTheDocument();
  expect(screen.queryByText('next')).not.toBeInTheDocument();
});
