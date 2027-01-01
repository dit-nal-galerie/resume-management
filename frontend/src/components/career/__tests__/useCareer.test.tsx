import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useCareer } from '../useCareer';
import { deleteCareer, listCareer } from '../careerData';

jest.mock('../careerData', () => ({
  listCareer: jest.fn(),
  saveCareer: jest.fn(),
  deleteCareer: jest.fn(),
}));

function Probe() {
  const { query } = useCareer('education');

  if (query.isError) return <div>load failed</div>;

  return <div>{query.data?.map((entry) => entry.institution).join(',') ?? 'loading'}</div>;
}

it('isolates career data between identities even when the second load fails', async () => {
  const list = listCareer as jest.Mock;

  list.mockReset();
  list.mockResolvedValueOnce([{ id: 1, institution: 'User A private school' }]);
  list.mockRejectedValueOnce(new Error('offline'));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const view = () => (
    <QueryClientProvider client={client}>
      <Probe />
    </QueryClientProvider>
  );

  client.setQueryData(['verifiedSessionIdentity'], 1);
  render(view());

  await screen.findByText('User A private school');
  client.setQueryData(['verifiedSessionIdentity'], 2);
  await waitFor(() => expect(screen.queryByText('User A private school')).not.toBeInTheDocument());
  await screen.findByText('load failed');
  expect(client.getQueryData(['career', 2, 'education'])).toBeUndefined();
  expect(client.getQueryData(['career', 1, 'education'])).toBeDefined();
  await waitFor(() => expect(list).toHaveBeenCalledTimes(2));
});

it('refreshes the shared career list after a successful deletion', async () => {
  const list = listCareer as jest.Mock;
  const remove = deleteCareer as jest.Mock;
  const sid = 'a'.repeat(43);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });

  list.mockReset();
  remove.mockReset();
  list.mockResolvedValueOnce([{ id: 1, institution: 'School' }]).mockResolvedValueOnce([]);
  remove.mockResolvedValue({ success: true });
  client.setQueryData(['verifiedSessionIdentity'], 1);
  client.setQueryData(['verifiedSessionSid'], sid);

  function DeleteProbe() {
    const { query, mutation } = useCareer('education');

    return (
      <>
        <div>{query.data?.length ? query.data[0].institution : 'empty'}</div>
        <button onClick={() => mutation.mutate({ deleteId: 1 })}>delete</button>
      </>
    );
  }

  render(
    <QueryClientProvider client={client}>
      <DeleteProbe />
    </QueryClientProvider>
  );
  await screen.findByText('School');
  fireEvent.click(screen.getByText('delete'));
  await screen.findByText('empty');
  expect(remove).toHaveBeenCalledWith('education', 1, 1, sid);
  expect(list).toHaveBeenCalledTimes(2);
});
