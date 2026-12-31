import React, { useState } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { createPortal } from 'react-dom';
import ProtectedSession from '../ProtectedSession';
import { getUserProfile } from '../../api/queries';

jest.mock('../../api/queries', () => ({ getUserProfile: jest.fn() }));

function Draft() {
  const [value, setValue] = useState('');

  return (
    <>
      <input aria-label="draft" value={value} onChange={(event) => setValue(event.target.value)} />
      {createPortal(<div>Private portal</div>, document.body)}
    </>
  );
}

it('hides the draft and portal while revalidating and preserves the same session draft', async () => {
  let resolveCheck!: (profile: { loginid: number; sid: string }) => void;
  const deferred = new Promise<{ loginid: number; sid: string }>((resolve) => {
    resolveCheck = resolve;
  });

  (getUserProfile as jest.Mock)
    .mockResolvedValueOnce({ loginid: 1, sid: 'a'.repeat(43) })
    .mockReturnValueOnce(deferred);
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <MemoryRouter initialEntries={['/career']}>
        <ProtectedSession>
          <Draft />
        </ProtectedSession>
      </MemoryRouter>
    </QueryClientProvider>
  );
  const input = await screen.findByLabelText('draft');

  fireEvent.change(input, { target: { value: 'unsaved' } });
  fireEvent.focus(window);
  await waitFor(() => expect(input).not.toBeVisible());
  expect(screen.getByText('Private portal')).not.toBeVisible();
  resolveCheck({ loginid: 1, sid: 'a'.repeat(43) });
  expect(await screen.findByLabelText('draft')).toHaveValue('unsaved');
  expect(screen.getByText('Private portal')).toBeVisible();
});

it('discards the draft when the verified sid changes', async () => {
  (getUserProfile as jest.Mock)
    .mockResolvedValueOnce({ loginid: 1, sid: 'a'.repeat(43) })
    .mockResolvedValueOnce({ loginid: 1, sid: 'b'.repeat(43) });
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <MemoryRouter initialEntries={['/career']}>
        <ProtectedSession>
          <Draft />
        </ProtectedSession>
      </MemoryRouter>
    </QueryClientProvider>
  );
  fireEvent.change(await screen.findByLabelText('draft'), { target: { value: 'unsaved' } });
  fireEvent.focus(window);
  await waitFor(() => expect(screen.getByLabelText('draft')).toHaveValue(''));
});

it.each([
  ['same session', 'a', 'unsaved'],
  ['different session', 'b', ''],
])(
  'keeps the draft hidden after a temporary failure and retries with %s',
  async (_label, sid, expected) => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    (getUserProfile as jest.Mock)
      .mockResolvedValueOnce({ loginid: 1, sid: 'a'.repeat(43) })
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce({ loginid: 1, sid: sid.repeat(43) });
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/career']}>
          <ProtectedSession>
            <Draft />
          </ProtectedSession>
        </MemoryRouter>
      </QueryClientProvider>
    );
    const input = await screen.findByLabelText('draft');

    client.setQueryData(['private-data'], 'cached');
    fireEvent.change(input, { target: { value: 'unsaved' } });
    fireEvent.focus(window);
    const alert = await screen.findByRole('alert');

    expect(input).not.toBeVisible();
    expect(screen.getByText('Private portal')).not.toBeVisible();
    expect(client.getQueryData(['private-data'])).toBe('cached');
    fireEvent.focus(window);
    expect(input).not.toBeVisible();
    fireEvent.click(alert.querySelector('button')!);
    await waitFor(() => expect(screen.getByLabelText('draft')).toHaveValue(expected));
    expect(client.getQueryData(['private-data'])).toBe(sid === 'a' ? 'cached' : undefined);
  }
);
