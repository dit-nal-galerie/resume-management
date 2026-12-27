import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import SkillsPage from '../SkillsPage';
import { useSkillLists } from '../useSkillLists';
import { useSessionIdentity } from '../../../shared/auth/sessionIdentity';

jest.mock('../useSkillLists');
jest.mock('../../../shared/auth/sessionIdentity');
jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, values?: { name?: string }) => (values?.name ? `${key} ${values.name}` : key),
  }),
}));

const mutateAsync = jest.fn();
const item = { id: 8, listId: 1, name: 'English', level: null, showLevel: false, displayOrder: 0 };
const list = { id: 1, category: 'languages', title: null, displayOrder: 0, items: [item] };

beforeEach(() => {
  jest.clearAllMocks();
  mutateAsync.mockResolvedValue(undefined);
  jest.mocked(useSessionIdentity).mockReturnValue(7);
  jest.mocked(useSkillLists).mockReturnValue({
    query: { isSuccess: true, data: [list] },
    preferences: {
      isSuccess: true,
      data: { professional: true, technical: true, soft: true, languages: true, other: false },
    },
    mutation: { isPending: false, mutateAsync },
  } as unknown as ReturnType<typeof useSkillLists>);
});

it('renders five categories and adds comma-separated skills', async () => {
  render(<SkillsPage />);
  expect(screen.getAllByRole('region')).toHaveLength(5);
  expect(screen.queryByText('skillLists.legacyNotice')).not.toBeInTheDocument();
  const section = within(screen.getByRole('region', { name: 'skillLists.categories.languages' }));

  fireEvent.change(section.getByLabelText('skillLists.names'), {
    target: { value: ' React, TypeScript, ' },
  });
  fireEvent.click(section.getByRole('button', { name: 'skillLists.addSkills' }));
  await waitFor(() =>
    expect(mutateAsync).toHaveBeenCalledWith({
      type: 'addItems',
      listId: 1,
      names: ['React', 'TypeScript'],
    })
  );
});

it.each(['query', 'preferences', 'mutation'] as const)(
  'displays %s errors without the obsolete notice',
  (source) => {
    const refetch = jest.fn();
    const state = {
      query: { isSuccess: true, data: [list] },
      preferences: {
        isSuccess: true,
        data: { professional: true, technical: true, soft: true, languages: true, other: false },
      },
      mutation: { isPending: false, mutateAsync },
    };

    jest.mocked(useSkillLists).mockReturnValue({
      ...state,
      [source]: { ...state[source], error: new Error('failed'), isError: true, refetch },
    } as unknown as ReturnType<typeof useSkillLists>);

    render(<SkillsPage />);
    expect(screen.getByRole('alert')).toHaveTextContent('skillLists.error');
    expect(screen.queryByText('skillLists.legacyNotice')).not.toBeInTheDocument();
    if (source !== 'mutation') {
      fireEvent.click(screen.getByRole('button', { name: 'skills.retry' }));
      expect(refetch).toHaveBeenCalledTimes(1);
    }
  }
);

it('saves language level and sets category display preference', () => {
  render(<SkillsPage />);
  fireEvent.change(screen.getByRole('slider'), { target: { value: '7' } });
  expect(screen.getByRole('slider')).toHaveAttribute('aria-valuetext', 'skillLists.native');
  fireEvent.click(screen.getByRole('button', { name: 'skillLists.saveItem' }));
  expect(mutateAsync).toHaveBeenCalledWith({
    type: 'updateItem',
    item: { ...item, level: 'Muttersprache' },
  });
  const section = within(screen.getByRole('region', { name: 'skillLists.categories.languages' }));

  fireEvent.click(section.getByRole('checkbox'));
  expect(mutateAsync).toHaveBeenCalledWith({
    type: 'setPreference',
    category: 'languages',
    showLevel: false,
  });
});

it('disables levels for hidden categories and only allows technical titles', () => {
  jest.mocked(useSkillLists).mockReturnValue({
    query: {
      isSuccess: true,
      data: [
        list,
        { ...list, id: 2, category: 'technical', items: [] },
        { ...list, id: 3, category: 'other', items: [] },
      ],
    },
    preferences: {
      isSuccess: true,
      data: { professional: true, technical: true, soft: true, languages: false, other: false },
    },
    mutation: { isPending: false, mutateAsync },
  } as unknown as ReturnType<typeof useSkillLists>);
  render(<SkillsPage />);
  expect(screen.getByRole('slider')).toBeDisabled();
  expect(screen.getAllByLabelText('skillLists.listTitle')).toHaveLength(1);
  expect(screen.getAllByRole('checkbox')).toHaveLength(4);
});

it('preserves a selected level when visibility is toggled off and back on', () => {
  const preferences = {
    professional: true,
    technical: true,
    soft: true,
    languages: true,
    other: false,
  };
  const setup = (visible: boolean) =>
    jest.mocked(useSkillLists).mockReturnValue({
      query: { isSuccess: true, data: [list] },
      preferences: { isSuccess: true, data: { ...preferences, languages: visible } },
      mutation: { isPending: false, mutateAsync },
    } as unknown as ReturnType<typeof useSkillLists>);

  setup(true);
  const { rerender } = render(<SkillsPage />);

  fireEvent.change(screen.getByRole('slider'), { target: { value: '6' } });
  setup(false);
  rerender(<SkillsPage />);
  expect(screen.getByRole('slider')).toBeDisabled();
  expect(screen.getByRole('slider')).toHaveValue('6');
  setup(true);
  rerender(<SkillsPage />);
  expect(screen.getByRole('slider')).toHaveValue('6');
});

it.each(['professional', 'technical', 'soft'])(
  'offers backend-compatible %s levels',
  (category) => {
    jest.mocked(useSkillLists).mockReturnValue({
      query: { isSuccess: true, data: [{ ...list, category }] },
      preferences: {
        isSuccess: true,
        data: { professional: true, technical: true, soft: true, languages: true, other: false },
      },
      mutation: { isPending: false, mutateAsync },
    } as unknown as ReturnType<typeof useSkillLists>);
    render(<SkillsPage />);
    const slider = screen.getByRole('slider', { name: 'skillLists.levelFor English' });

    expect(slider).toHaveAttribute('max', '4');
    expect(slider).toHaveAttribute('aria-valuetext', 'skillLists.noLevel');
    fireEvent.change(slider, { target: { value: '4' } });
    expect(slider).toHaveAttribute('aria-valuetext', 'skillLists.levels.expert');
    fireEvent.click(screen.getByRole('button', { name: 'skillLists.saveItem' }));
    expect(mutateAsync).toHaveBeenCalledWith({
      type: 'updateItem',
      item: { ...item, level: 'expert' },
    });
  }
);

it('preserves the native alias until the language level is changed', () => {
  jest.mocked(useSkillLists).mockReturnValue({
    query: { isSuccess: true, data: [{ ...list, items: [{ ...item, level: 'native' }] }] },
    preferences: {
      isSuccess: true,
      data: { professional: true, technical: true, soft: true, languages: true, other: false },
    },
    mutation: { isPending: false, mutateAsync },
  } as unknown as ReturnType<typeof useSkillLists>);
  render(<SkillsPage />);
  const slider = screen.getByRole('slider');

  expect(slider).toHaveValue('7');
  expect(slider).toHaveAttribute('max', '7');
  fireEvent.click(screen.getByRole('button', { name: 'skillLists.saveItem' }));
  expect(mutateAsync).toHaveBeenCalledWith({
    type: 'updateItem',
    item: { ...item, level: 'native' },
  });
  fireEvent.change(slider, { target: { value: '0' } });
  fireEvent.click(screen.getByRole('button', { name: 'skillLists.saveItem' }));
  expect(mutateAsync).toHaveBeenLastCalledWith({
    type: 'updateItem',
    item: { ...item, level: null },
  });
});

it('requires confirmation before deleting a list', () => {
  const confirm = jest
    .spyOn(window, 'confirm')
    .mockReturnValueOnce(false)
    .mockReturnValueOnce(true);

  render(<SkillsPage />);
  const button = screen.getByRole('button', { name: 'skillLists.deleteList' });

  fireEvent.click(button);
  expect(mutateAsync).not.toHaveBeenCalled();
  fireEvent.click(button);
  expect(mutateAsync).toHaveBeenCalledWith({ type: 'deleteList', id: 1 });
  confirm.mockRestore();
});

it('does not render private data without a verified identity', () => {
  jest.mocked(useSessionIdentity).mockReturnValue(undefined);
  render(<SkillsPage />);
  expect(useSkillLists).not.toHaveBeenCalled();
});
