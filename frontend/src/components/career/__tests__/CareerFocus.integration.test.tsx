import React from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import ProtectedSession from '../../../shared/auth/ProtectedSession';
import {
  getUserProfile,
  listCareerFiles,
  deleteCareerFile,
  uploadCareerFile,
  reorderCareerFiles,
} from '../../../shared/api/queries';
import CareerPage from '../CareerPage';
import { deleteCareer, listCareer, saveCareer } from '../careerData';

jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
jest.mock('../../../shared/api/queries', () => ({
  ...jest.requireActual('../../../shared/api/queries'),
  getUserProfile: jest.fn(),
  listCareerFiles: jest.fn(),
  deleteCareerFile: jest.fn(),
  uploadCareerFile: jest.fn(),
  reorderCareerFiles: jest.fn(),
}));
jest.mock('../careerData', () => ({
  ...jest.requireActual('../careerData'),
  listCareer: jest.fn(),
  deleteCareer: jest.fn(),
  saveCareer: jest.fn(),
}));

const sid = 'a'.repeat(43);

beforeEach(() => {
  jest.clearAllMocks();
  (getUserProfile as jest.Mock).mockResolvedValue({ loginid: 1, sid });
  (listCareer as jest.Mock).mockImplementation((type: string) =>
    Promise.resolve(
      type === 'experience'
        ? [{ id: 7, category: 'Arbeit', employer: 'Employer', start_date: '2020-01-01' }]
        : []
    )
  );
  (listCareerFiles as jest.Mock).mockResolvedValue([]);
});

async function setup(fileCount = 1) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } },
  });
  const view = render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/career']}>
        <ProtectedSession>
          <CareerPage />
        </ProtectedSession>
      </MemoryRouter>
    </QueryClientProvider>
  );

  await screen.findByText('Employer');
  await waitFor(() => expect(listCareerFiles).toHaveBeenCalledTimes(fileCount));
  await waitFor(() => expect(screen.queryByText('careerFiles.loading')).not.toBeInTheDocument());

  return { client, view };
}

function expectNoFileWrites() {
  expect(deleteCareerFile).not.toHaveBeenCalled();
  expect(uploadCareerFile).not.toHaveBeenCalled();
  expect(reorderCareerFiles).not.toHaveBeenCalled();
}

it('does not revalidate or reload files on focus', async () => {
  const { client, view } = await setup();

  fireEvent.focus(window);
  expect(getUserProfile).toHaveBeenCalledTimes(1);
  expect(listCareerFiles).toHaveBeenCalledTimes(1);
  expect(listCareerFiles).toHaveBeenLastCalledWith('experience', 7, 1, sid);
  expect(screen.queryByText('career.saveError')).not.toBeInTheDocument();
  expect(deleteCareer).not.toHaveBeenCalled();
  expect(saveCareer).not.toHaveBeenCalled();
  expectNoFileWrites();
  view.unmount();
  client.clear();
});

it('allows deletion after focus without a session recheck', async () => {
  let schools = [{ id: 8, category: 'Schule', institution: 'School', start_date: '2020-01-01' }];

  (listCareer as jest.Mock).mockImplementation((type: string) =>
    Promise.resolve(
      type === 'education'
        ? [...schools]
        : [{ id: 7, category: 'Arbeit', employer: 'Employer', start_date: '2020-01-01' }]
    )
  );
  (deleteCareer as jest.Mock).mockImplementation(async () => {
    schools = [];
  });
  const confirm = jest.spyOn(window, 'confirm').mockReturnValue(true);
  const { client, view } = await setup(2);

  await screen.findByText('School');
  fireEvent.focus(window);
  expect(getUserProfile).toHaveBeenCalledTimes(1);
  expect(deleteCareer).not.toHaveBeenCalled();
  const button = await screen.findByRole('button', { name: 'career.delete School' });

  fireEvent.click(button);
  await waitFor(() => expect(deleteCareer).toHaveBeenCalledWith('education', 8, 1, sid));
  await waitFor(() => expect(screen.queryByText('School')).not.toBeInTheDocument());
  expect(screen.queryByText('career.saveError')).not.toBeInTheDocument();
  expect(schools).toEqual([]);
  confirm.mockRestore();
  view.unmount();
  client.clear();
});

it('shows the mutation error only after the pending delete fails across focus', async () => {
  let rejectDelete: (error: Error) => void = () => undefined;

  (deleteCareer as jest.Mock).mockReturnValue(
    new Promise((_, reject) => {
      rejectDelete = reject;
    })
  );
  const confirm = jest.spyOn(window, 'confirm').mockReturnValue(true);
  const { client, view } = await setup();
  const section = within(screen.getByRole('region', { name: 'career.categories.Arbeit' }));

  fireEvent.click(section.getByRole('button', { name: 'career.delete Employer' }));
  await waitFor(() => expect(deleteCareer).toHaveBeenCalledTimes(1));
  fireEvent.focus(window);
  expect(getUserProfile).toHaveBeenCalledTimes(1);
  expect(listCareerFiles).toHaveBeenCalledTimes(1);
  expect(section.queryByText('career.saveError')).not.toBeInTheDocument();
  await act(async () => rejectDelete(new Error('delete failed')));
  expect(await section.findByText('career.saveError')).toBeInTheDocument();
  expect(deleteCareer).toHaveBeenCalledTimes(1);
  expect(saveCareer).not.toHaveBeenCalled();
  expectNoFileWrites();
  confirm.mockRestore();
  view.unmount();
  client.clear();
});
