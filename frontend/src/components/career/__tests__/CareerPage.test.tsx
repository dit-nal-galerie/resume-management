import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import CareerPage from '../CareerPage';
import { useCareer } from '../useCareer';
import { saveCareer } from '../careerData';
import { listCareerFiles } from '../../../shared/api/queries';

jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
jest.mock('../useCareer');
jest.mock('../../../shared/auth/sessionIdentity', () => ({
  useSessionIdentity: () => 1,
  useSessionSid: () => 'a'.repeat(43),
  useVerifiedSessionGeneration: () =>
    jest.requireActual('../../../shared/auth/sessionChanges').sessionGeneration(),
}));
jest.mock('../careerData', () => ({
  ...jest.requireActual('../careerData'),
  saveCareer: jest.fn(),
}));
jest.mock('../../../shared/api/queries', () => ({
  listCareerFiles: jest.fn(),
}));

const mutateAsync = jest.fn();
const clearError = jest.fn();
const refetch = jest.fn();
const school = {
  id: 1,
  category: 'Schule',
  institution: 'School',
  field_of_study: 'Science',
  qualification: 'Diploma',
  start_date: '2020-01-01',
  end_date: null,
};

function renderCareerPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });

  return render(
    <QueryClientProvider client={client}>
      <CareerPage />
    </QueryClientProvider>
  );
}

function setup(options: { error?: boolean; loadError?: boolean; pending?: boolean } = {}) {
  (useCareer as jest.Mock).mockImplementation((type: string) => ({
    query: {
      isSuccess: !options.loadError,
      isError: options.loadError,
      data: type === 'education' ? [school] : [],
      refetch,
    },
    mutation: { mutateAsync, isPending: options.pending },
    error: options.error,
    clearError,
  }));
  renderCareerPage();

  return within(screen.getByRole('region', { name: 'career.categories.Schule' }));
}

function fillEducation() {
  fireEvent.change(screen.getByLabelText(/career.fields.institution/), {
    target: { value: 'New school' },
  });
  fireEvent.change(screen.getByLabelText(/career.fields.field_of_study/), {
    target: { value: 'Math' },
  });
  fireEvent.change(screen.getByLabelText(/career.fields.qualification/), {
    target: { value: 'Degree' },
  });
  fireEvent.change(screen.getByLabelText(/career.fields.start_date/), {
    target: { value: '2022-01-01' },
  });
}

beforeEach(() => {
  jest.resetAllMocks();
  mutateAsync.mockResolvedValue(undefined);
  refetch.mockResolvedValue(undefined);
  (listCareerFiles as jest.Mock).mockResolvedValue([]);
  (saveCareer as jest.Mock).mockResolvedValue({ ...school });
});

it('renders bundled SVG icons in the accessible career action buttons', () => {
  const section = setup();

  for (const name of [
    'career.add career.categories.Schule',
    'career.edit School',
    'career.add School',
    'career.delete School',
  ]) {
    const button = section.getByRole('button', { name });

    expect(button).toHaveAttribute('type', 'button');
    expect(button.querySelector('svg path')).not.toBeNull();
  }
});

it('displays an em dash for an empty end date', () => {
  (useCareer as jest.Mock).mockImplementation((type: string) => ({
    query: {
      isSuccess: true,
      data:
        type === 'education'
          ? [{ id: 1, category: 'Schule', institution: 'School', end_date: null }]
          : [],
    },
    mutation: {},
    error: false,
    clearError: jest.fn(),
  }));
  renderCareerPage();
  const entry = screen.getByText('School').closest('li');

  expect(entry).not.toBeNull();
  expect(within(entry as HTMLElement).getAllByText('—').length).toBeGreaterThan(0);
  expect(
    within(entry as HTMLElement).getByText(/career.fields.end_date/).parentElement
  ).toHaveTextContent('career.fields.end_date: —');
});

it('validates required fields and date order with accessible field errors', async () => {
  const section = setup();

  fireEvent.click(section.getByRole('button', { name: 'career.add career.categories.Schule' }));
  await screen.findByLabelText(/career.fields.institution/);
  fireEvent.click(screen.getByRole('button', { name: 'career.save' }));
  const institution = screen.getByLabelText(/career.fields.institution/);

  expect(institution).toHaveAttribute('aria-invalid', 'true');
  expect(institution).toHaveAttribute('aria-describedby', 'Schule-institution-error');
  expect(screen.getByText('career.invalid')).toBeInTheDocument();
  expect(saveCareer).not.toHaveBeenCalled();

  fillEducation();
  fireEvent.change(screen.getByLabelText(/career.fields.end_date/), {
    target: { value: '2021-01-01' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'career.save' }));
  expect(screen.getByText('career.validation.dateOrder')).toBeInTheDocument();
  expect(saveCareer).not.toHaveBeenCalled();
});

it('adds an entry with its category and resets the form after success', async () => {
  const section = setup();

  fireEvent.click(section.getByRole('button', { name: 'career.add career.categories.Schule' }));
  await screen.findByLabelText(/career.fields.institution/);
  fillEducation();
  fireEvent.click(screen.getByRole('button', { name: 'career.save' }));
  await waitFor(() =>
    expect(saveCareer).toHaveBeenCalledWith(
      'education',
      {
        category: 'Schule',
        institution: 'New school',
        field_of_study: 'Math',
        qualification: 'Degree',
        start_date: '2022-01-01',
        end_date: null,
      },
      undefined,
      1,
      'a'.repeat(43)
    )
  );
  await waitFor(() => expect(screen.queryByLabelText(/career.fields.institution/)).toBeNull());
  fireEvent.click(section.getByRole('button', { name: 'career.add career.categories.Schule' }));
  expect(await screen.findByLabelText(/career.fields.institution/)).toHaveValue('');
});

it('populates and saves an edit, while cancel discards changes', async () => {
  const section = setup();

  fireEvent.click(section.getByRole('button', { name: 'career.edit School' }));
  expect(await screen.findByLabelText(/career.fields.institution/)).toHaveValue('School');
  fireEvent.change(screen.getByLabelText(/career.fields.institution/), {
    target: { value: 'Changed' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'career.cancel' }));
  expect(saveCareer).not.toHaveBeenCalled();
  fireEvent.click(section.getByRole('button', { name: 'career.edit School' }));
  expect(await screen.findByLabelText(/career.fields.institution/)).toHaveValue('School');
  fireEvent.change(screen.getByLabelText(/career.fields.institution/), {
    target: { value: 'Updated' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'career.save' }));
  await waitFor(() =>
    expect(saveCareer).toHaveBeenCalledWith(
      'education',
      {
        category: 'Schule',
        institution: 'Updated',
        field_of_study: 'Science',
        qualification: 'Diploma',
        start_date: '2020-01-01',
        end_date: null,
      },
      1,
      1,
      'a'.repeat(43)
    )
  );
});

it('deletes only after confirmation', async () => {
  const confirm = jest
    .spyOn(window, 'confirm')
    .mockReturnValueOnce(false)
    .mockReturnValueOnce(true);
  const section = setup();

  fireEvent.click(section.getByRole('button', { name: 'career.delete School' }));
  expect(mutateAsync).not.toHaveBeenCalled();
  fireEvent.click(section.getByRole('button', { name: 'career.delete School' }));
  expect(confirm).toHaveBeenCalledWith('career.confirmDelete');
  expect(mutateAsync).toHaveBeenCalledWith({ deleteId: 1 });
  await waitFor(() => expect(screen.queryByLabelText(/career.fields.institution/)).toBeNull());
  confirm.mockRestore();
});

it('keeps the form open after a failed save and exposes the error', async () => {
  (saveCareer as jest.Mock).mockRejectedValue(new Error('save failed'));
  const section = setup({ error: true });

  expect(section.getByText('career.saveError')).toHaveAttribute('role', 'alert');
  fireEvent.click(section.getByRole('button', { name: 'career.add career.categories.Schule' }));
  await screen.findByLabelText(/career.fields.institution/);
  fillEducation();
  fireEvent.click(screen.getByRole('button', { name: 'career.save' }));
  await waitFor(() => expect(saveCareer).toHaveBeenCalled());
  expect(await screen.findByText('careerDraft.unknown')).toBeInTheDocument();
  expect(screen.getByLabelText(/career.fields.institution/)).toHaveValue('New school');
});

it('offers a retry on load failure and disables actions while pending', () => {
  const section = setup({ loadError: true, pending: true });

  expect(section.getByText('career.loadError')).toBeInTheDocument();
  fireEvent.click(section.getByRole('button', { name: 'career.retry' }));
  expect(refetch).toHaveBeenCalledTimes(1);
  expect(section.getByRole('button', { name: 'career.edit School' })).toBeDisabled();
  expect(section.getByRole('button', { name: 'career.delete School' })).toBeDisabled();
});

it('opens an empty category form from the entry plus and discards it on cancel', async () => {
  const section = setup();

  fireEvent.click(section.getByRole('button', { name: 'career.add School' }));
  expect(screen.getByRole('dialog', { name: 'career.add' })).toBeInTheDocument();
  expect(await screen.findByLabelText(/career.fields.institution/)).toHaveValue('');
  fireEvent.click(screen.getByRole('button', { name: 'career.cancel' }));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(saveCareer).not.toHaveBeenCalled();
});

it('orders cards by descending start date within their category', () => {
  (useCareer as jest.Mock).mockImplementation((type: string) => ({
    query: {
      isSuccess: true,
      data:
        type === 'education'
          ? [school, { ...school, id: 2, institution: 'Newer', start_date: '2024-01-01' }]
          : [],
    },
    mutation: {},
    clearError,
  }));
  renderCareerPage();
  const section = within(screen.getByRole('region', { name: 'career.categories.Schule' }));
  const cards = section.getAllByRole('listitem');

  expect(cards[0]).toHaveTextContent('Newer');
  expect(cards[1]).toHaveTextContent('School');
});
