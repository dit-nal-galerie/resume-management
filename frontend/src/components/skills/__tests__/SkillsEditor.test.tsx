import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import SkillsEditor from '../SkillsEditor';
import { useSkills } from '../useSkills';
import { useSessionIdentity } from '../../../shared/auth/sessionIdentity';
import { ApiError } from '../../../shared/api/apiRequest';

jest.mock('../useSkills');
jest.mock('../../../shared/auth/sessionIdentity');
jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, values?: { name: string }) => (values ? `${key} ${values.name}` : key),
  }),
}));

const mockUseSkills = jest.mocked(useSkills);
const mockIdentity = jest.mocked(useSessionIdentity);
const mutateAsync = jest.fn();
const mutate = jest.fn();
const reset = jest.fn();

function setup(
  skills = [{ id: 1, skillName: 'React', level: 1, displayOrder: 0 }],
  error: Error | null = null
) {
  mockIdentity.mockReturnValue(7);
  mockUseSkills.mockReturnValue({
    query: { isLoading: false, isError: false, isSuccess: true, data: skills, error: null },
    mutation: { isPending: false, error, mutateAsync, mutate, reset },
  } as unknown as ReturnType<typeof useSkills>);

  return render(<SkillsEditor />);
}

beforeEach(() => {
  jest.clearAllMocks();
  mutateAsync.mockResolvedValue(undefined);
});

test('adds using the keyboard and removes an accessible chip', async () => {
  setup();
  fireEvent.change(screen.getByLabelText('skills.name'), { target: { value: ' TypeScript ' } });
  fireEvent.submit(screen.getByLabelText('skills.name').closest('form')!);
  await waitFor(() => expect(mutateAsync).toHaveBeenCalledWith({ name: 'TypeScript' }));
  expect(screen.getByLabelText('skills.name')).toHaveValue('');
  fireEvent.click(screen.getByRole('button', { name: 'skills.remove React' }));
  expect(mutate).toHaveBeenCalledWith({ id: 1 });
});

test('renders empty and duplicate error', () => {
  setup([], new ApiError(409, 'backend.error.conflict.skillExists'));
  expect(screen.getByText('skills.empty')).toBeInTheDocument();
  expect(screen.getByRole('alert')).toHaveTextContent('backend.error.conflict.skillExists');
});

test('does not render private skills before session verification', () => {
  mockIdentity.mockReturnValue(undefined);
  render(<SkillsEditor />);
  expect(screen.queryByText('skills.title')).not.toBeInTheDocument();
  expect(mockUseSkills).not.toHaveBeenCalled();
});
