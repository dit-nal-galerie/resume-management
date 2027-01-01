import React from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import CareerPage from '../CareerPage';
import { deleteCareer, listCareer } from '../careerData';

jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
jest.mock('../../../shared/auth/sessionIdentity', () => ({
  useSessionIdentity: () => 1,
  useSessionSid: () => 'a'.repeat(43),
  useVerifiedSessionGeneration: () => undefined,
}));
jest.mock('../careerData', () => ({
  ...jest.requireActual('../careerData'),
  listCareer: jest.fn(),
  deleteCareer: jest.fn(),
}));

it('removes a confirmed deleted job without waiting for a stalled refresh or reloading', async () => {
  const job = {
    id: 7,
    category: 'Arbeit',
    employer: 'Example employer',
    position: 'Developer',
    responsibilities: 'Development',
    start_date: '2020-01-01',
    end_date: null,
  };
  let releaseRefresh: (entries: (typeof job)[]) => void = () => undefined;
  const refresh = new Promise<(typeof job)[]>((resolve) => {
    releaseRefresh = resolve;
  });
  let experienceCalls = 0;

  (listCareer as jest.Mock).mockImplementation((type: string) => {
    if (type === 'education') return Promise.resolve([]);

    return ++experienceCalls === 1 ? Promise.resolve([job]) : refresh;
  });
  (deleteCareer as jest.Mock).mockResolvedValue(undefined);
  const confirm = jest.spyOn(window, 'confirm').mockReturnValue(true);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });

  const view = render(
    <QueryClientProvider client={client}>
      <CareerPage />
    </QueryClientProvider>
  );

  fireEvent.click(await screen.findByRole('button', { name: 'career.delete Example employer' }));
  await waitFor(() =>
    expect(deleteCareer).toHaveBeenCalledWith('experience', 7, 1, 'a'.repeat(43))
  );
  await waitFor(() => expect(screen.queryByText('Example employer')).not.toBeInTheDocument());
  expect(experienceCalls).toBeGreaterThan(1);
  releaseRefresh([]);
  view.unmount();
  client.clear();
  confirm.mockRestore();
});

it('keeps the job visible when the delete request fails', async () => {
  (listCareer as jest.Mock).mockImplementation((type: string) =>
    Promise.resolve(
      type === 'experience'
        ? [{ id: 8, category: 'Arbeit', employer: 'Retained employer', start_date: '2020-01-01' }]
        : []
    )
  );
  (deleteCareer as jest.Mock).mockRejectedValue(new Error('delete failed'));
  const confirm = jest.spyOn(window, 'confirm').mockReturnValue(true);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const view = render(
    <QueryClientProvider client={client}>
      <CareerPage />
    </QueryClientProvider>
  );

  fireEvent.click(await screen.findByRole('button', { name: 'career.delete Retained employer' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('career.saveError');
  expect(screen.getByText('Retained employer')).toBeInTheDocument();
  view.unmount();
  client.clear();
  confirm.mockRestore();
});

it.each([
  { type: 'education', category: 'Schule', name: 'Example school', field: 'institution' },
  { type: 'experience', category: 'Arbeit', name: 'Example job', field: 'employer' },
])('does not report a delete error when the $category refresh later fails', async (scenario) => {
  const entry = {
    id: 21,
    category: scenario.category,
    [scenario.field]: scenario.name,
    start_date: '2020-01-01',
  };
  let rejectRefresh: (reason: Error) => void = () => undefined;
  const refresh = new Promise<never>((_, reject) => {
    rejectRefresh = reject;
  });
  let calls = 0;

  (listCareer as jest.Mock).mockImplementation((type: string) => {
    if (type !== scenario.type) return Promise.resolve([]);

    return ++calls === 1 ? Promise.resolve([entry]) : refresh;
  });
  (deleteCareer as jest.Mock).mockResolvedValue(undefined);
  const confirm = jest.spyOn(window, 'confirm').mockReturnValue(true);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const view = render(
    <QueryClientProvider client={client}>
      <CareerPage />
    </QueryClientProvider>
  );
  const section = within(
    screen.getByRole('region', { name: `career.categories.${scenario.category}` })
  );

  fireEvent.click(await section.findByRole('button', { name: `career.delete ${scenario.name}` }));
  await waitFor(() => expect(section.queryByText(scenario.name)).not.toBeInTheDocument());
  expect(calls).toBeGreaterThan(1);
  expect(section.queryByText('career.saveError')).not.toBeInTheDocument();
  await act(async () => rejectRefresh(new Error('refresh failed')));
  expect(await section.findByText('career.loadError')).toBeInTheDocument();
  expect(section.queryByText('career.saveError')).not.toBeInTheDocument();
  expect(section.queryByText(scenario.name)).not.toBeInTheDocument();
  view.unmount();
  client.clear();
  confirm.mockRestore();
});

it.each([
  { type: 'education', category: 'Schule', name: 'Ambiguous school', field: 'institution' },
  { type: 'experience', category: 'Arbeit', name: 'Ambiguous job', field: 'employer' },
])(
  'can show save error and empty $category after an ambiguous DELETE failure and later refetch',
  async (scenario) => {
    const entry = {
      id: 22,
      category: scenario.category,
      [scenario.field]: scenario.name,
      start_date: '2020-01-01',
    };
    let serverEntries = [entry];

    (listCareer as jest.Mock).mockImplementation((type: string) =>
      Promise.resolve(type === scenario.type ? serverEntries : [])
    );
    (deleteCareer as jest.Mock).mockImplementation(async () => {
      serverEntries = [];
      throw new Error('response lost after server deletion');
    });
    const confirm = jest.spyOn(window, 'confirm').mockReturnValue(true);
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const view = render(
      <QueryClientProvider client={client}>
        <CareerPage />
      </QueryClientProvider>
    );
    const section = within(
      screen.getByRole('region', { name: `career.categories.${scenario.category}` })
    );

    fireEvent.click(await section.findByRole('button', { name: `career.delete ${scenario.name}` }));
    expect(await section.findByText('career.saveError')).toBeInTheDocument();
    expect(section.getByText(scenario.name)).toBeInTheDocument();
    await act(async () => {
      await client.refetchQueries({ queryKey: ['career', 1, scenario.type] });
    });
    expect(await section.findByText('career.empty')).toBeInTheDocument();
    expect(section.getByText('career.saveError')).toBeInTheDocument();
    view.unmount();
    client.clear();
    confirm.mockRestore();
  }
);
