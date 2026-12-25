import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import CareerPage from '../CareerPage';
import { useCareer } from '../useCareer';

jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
jest.mock('../useCareer');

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
  render(<CareerPage />);

  return within(screen.getByRole('region', { name: 'career.categories.Schule' }));
}

function fillEducation(section: ReturnType<typeof within>) {
  fireEvent.change(section.getByLabelText(/career.fields.institution/), {
    target: { value: 'New school' },
  });
  fireEvent.change(section.getByLabelText(/career.fields.field_of_study/), {
    target: { value: 'Math' },
  });
  fireEvent.change(section.getByLabelText(/career.fields.qualification/), {
    target: { value: 'Degree' },
  });
  fireEvent.change(section.getByLabelText(/career.fields.start_date/), {
    target: { value: '2022-01-01' },
  });
}

beforeEach(() => {
  jest.resetAllMocks();
  mutateAsync.mockResolvedValue(undefined);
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
  render(<CareerPage />);
  const entry = screen.getByText('School').closest('li');

  expect(entry).not.toBeNull();
  expect(within(entry as HTMLElement).getAllByText('—').length).toBeGreaterThan(0);
  expect(
    within(entry as HTMLElement).getByText(/career.fields.end_date/).parentElement
  ).toHaveTextContent('career.fields.end_date: —');
});

it('validates required fields and date order with accessible field errors', () => {
  const section = setup();

  fireEvent.click(section.getByRole('button', { name: 'career.add' }));
  fireEvent.click(section.getByRole('button', { name: 'career.save' }));
  const institution = section.getByLabelText(/career.fields.institution/);

  expect(institution).toHaveAttribute('aria-invalid', 'true');
  expect(institution).toHaveAttribute('aria-describedby', 'Schule-institution-error');
  expect(section.getByText('career.invalid')).toBeInTheDocument();
  expect(mutateAsync).not.toHaveBeenCalled();

  fillEducation(section);
  fireEvent.change(section.getByLabelText(/career.fields.end_date/), {
    target: { value: '2021-01-01' },
  });
  fireEvent.click(section.getByRole('button', { name: 'career.save' }));
  expect(section.getByText('career.validation.dateOrder')).toBeInTheDocument();
  expect(mutateAsync).not.toHaveBeenCalled();
});

it('adds an entry with its category and resets the form after success', async () => {
  const section = setup();

  fireEvent.click(section.getByRole('button', { name: 'career.add' }));
  fillEducation(section);
  fireEvent.click(section.getByRole('button', { name: 'career.save' }));
  await waitFor(() =>
    expect(mutateAsync).toHaveBeenCalledWith({
      values: {
        category: 'Schule',
        institution: 'New school',
        field_of_study: 'Math',
        qualification: 'Degree',
        start_date: '2022-01-01',
        end_date: null,
      },
      id: undefined,
    })
  );
  await waitFor(() => expect(section.queryByLabelText(/career.fields.institution/)).toBeNull());
  fireEvent.click(section.getByRole('button', { name: 'career.add' }));
  expect(section.getByLabelText(/career.fields.institution/)).toHaveValue('');
});

it('populates and saves an edit, while cancel discards changes', async () => {
  const section = setup();

  fireEvent.click(section.getByRole('button', { name: 'career.edit School' }));
  expect(section.getByLabelText(/career.fields.institution/)).toHaveValue('School');
  fireEvent.change(section.getByLabelText(/career.fields.institution/), {
    target: { value: 'Changed' },
  });
  fireEvent.click(section.getByRole('button', { name: 'career.cancel' }));
  expect(mutateAsync).not.toHaveBeenCalled();
  fireEvent.click(section.getByRole('button', { name: 'career.edit School' }));
  expect(section.getByLabelText(/career.fields.institution/)).toHaveValue('School');
  fireEvent.change(section.getByLabelText(/career.fields.institution/), {
    target: { value: 'Updated' },
  });
  fireEvent.click(section.getByRole('button', { name: 'career.save' }));
  await waitFor(() =>
    expect(mutateAsync).toHaveBeenCalledWith({
      id: 1,
      values: {
        category: 'Schule',
        institution: 'Updated',
        field_of_study: 'Science',
        qualification: 'Diploma',
        start_date: '2020-01-01',
        end_date: null,
      },
    })
  );
});

it('deletes only after confirmation and closes an open edit on success', async () => {
  const confirm = jest
    .spyOn(window, 'confirm')
    .mockReturnValueOnce(false)
    .mockReturnValueOnce(true);
  const section = setup();

  fireEvent.click(section.getByRole('button', { name: 'career.delete School' }));
  expect(mutateAsync).not.toHaveBeenCalled();
  fireEvent.click(section.getByRole('button', { name: 'career.edit School' }));
  fireEvent.click(section.getByRole('button', { name: 'career.delete School' }));
  expect(confirm).toHaveBeenCalledWith('career.confirmDelete');
  expect(mutateAsync).toHaveBeenCalledWith({ deleteId: 1 });
  await waitFor(() => expect(section.queryByLabelText(/career.fields.institution/)).toBeNull());
  confirm.mockRestore();
});

it('keeps the form open after a failed save and exposes the error', async () => {
  mutateAsync.mockRejectedValue(new Error('save failed'));
  const section = setup({ error: true });

  expect(section.getByText('career.saveError')).toHaveAttribute('role', 'alert');
  fireEvent.click(section.getByRole('button', { name: 'career.add' }));
  expect(clearError).toHaveBeenCalled();
  fillEducation(section);
  fireEvent.click(section.getByRole('button', { name: 'career.save' }));
  await waitFor(() => expect(mutateAsync).toHaveBeenCalled());
  expect(section.getByLabelText(/career.fields.institution/)).toHaveValue('New school');
});

it('offers a retry on load failure and disables actions while pending', () => {
  const section = setup({ loadError: true, pending: true });

  expect(section.getByText('career.loadError')).toBeInTheDocument();
  fireEvent.click(section.getByRole('button', { name: 'career.retry' }));
  expect(refetch).toHaveBeenCalledTimes(1);
  expect(section.getByRole('button', { name: 'career.edit School' })).toBeDisabled();
  expect(section.getByRole('button', { name: 'career.delete School' })).toBeDisabled();
});
