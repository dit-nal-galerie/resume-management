import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import SkillsPage from '../SkillsPage';
import * as api from '../../../shared/api/queries';
import { useSessionIdentity } from '../../../shared/auth/sessionIdentity';
import { recheckSession } from '../../../shared/auth/sessionChanges';

jest.mock('../../../shared/api/queries');
jest.mock('../../../shared/auth/sessionIdentity');
jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, values?: { name?: string }) => (values?.name ? `${key} ${values.name}` : key),
  }),
}));

const item = { id: 8, listId: 1, name: 'English', level: null, showLevel: false, displayOrder: 0 };
const list = { id: 1, category: 'languages' as const, title: null, displayOrder: 0 };

beforeEach(() => {
  jest.resetAllMocks();
  jest.mocked(useSessionIdentity).mockReturnValue(7);
  jest.spyOn(window, 'confirm').mockReturnValue(true);
  jest.mocked(api.listSkillLists).mockResolvedValue([list]);
  jest.mocked(api.listSkillItems).mockResolvedValue([item]);
  jest.mocked(api.getSkillLevelPreferences).mockResolvedValue({
    professional: true,
    technical: true,
    soft: true,
    languages: true,
    other: false,
  });
});

afterEach(() => jest.restoreAllMocks());

function setup() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });

  render(
    <QueryClientProvider client={client}>
      <SkillsPage />
    </QueryClientProvider>
  );

  return client;
}

it('removes the confirmed item without reload while the reconciliation refetch is delayed', async () => {
  let resolveRefetch!: (items: api.SkillItem[]) => void;
  const delayed = new Promise<api.SkillItem[]>((resolve) => {
    resolveRefetch = resolve;
  });

  jest.mocked(api.listSkillItems).mockResolvedValueOnce([item]).mockReturnValueOnce(delayed);
  jest.mocked(api.deleteSkillItem).mockResolvedValue();
  setup();
  fireEvent.click(
    await screen.findByRole('button', { name: 'skillLists.deleteItemLabel English' })
  );
  await waitFor(() => expect(api.deleteSkillItem).toHaveBeenCalledWith(7, 8));
  await waitFor(() => expect(api.listSkillItems).toHaveBeenCalledTimes(2));
  expect(screen.queryByText('English')).not.toBeInTheDocument();
  await act(async () => resolveRefetch([]));
  expect(screen.queryByText('English')).not.toBeInTheDocument();
});

it('keeps the item and shows an error when DELETE fails', async () => {
  jest.mocked(api.deleteSkillItem).mockRejectedValue(new Error('failed'));
  setup();
  fireEvent.click(
    await screen.findByRole('button', { name: 'skillLists.deleteItemLabel English' })
  );
  expect(await screen.findByRole('alert')).toHaveTextContent('skillLists.error');
  expect(screen.getByText('English')).toBeInTheDocument();
  expect(api.listSkillItems).toHaveBeenCalledTimes(1);
});

it('does not update either identity cache when the session changes before DELETE completes', async () => {
  let resolveDelete!: () => void;

  jest.mocked(api.deleteSkillItem).mockReturnValue(
    new Promise<void>((resolve) => {
      resolveDelete = resolve;
    })
  );
  const client = setup();

  client.setQueryData(['skill-lists', 9], [{ ...list, items: [item] }]);
  fireEvent.click(
    await screen.findByRole('button', { name: 'skillLists.deleteItemLabel English' })
  );
  await waitFor(() => expect(api.deleteSkillItem).toHaveBeenCalledWith(7, 8));
  act(() => recheckSession());
  await act(async () => resolveDelete());
  expect(await screen.findByRole('alert')).toHaveTextContent('skillLists.error');
  expect(screen.getByText('English')).toBeInTheDocument();
  expect(client.getQueryData(['skill-lists', 9])).toEqual([{ ...list, items: [item] }]);
  expect(api.listSkillItems).toHaveBeenCalledTimes(1);
});
