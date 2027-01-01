import React, { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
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

it('keeps the draft and portal visible without revalidating on focus', async () => {
  (getUserProfile as jest.Mock).mockResolvedValueOnce({ loginid: 1, sid: 'a'.repeat(43) });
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
  expect(input).toBeVisible();
  expect(input).toHaveValue('unsaved');
  expect(screen.getByText('Private portal')).toBeVisible();
  expect(getUserProfile).toHaveBeenCalledTimes(1);
});
