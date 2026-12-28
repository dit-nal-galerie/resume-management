import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import ProfileKeywords from '../ProfileKeywords';
import { saveProfileKeywords } from '../../../shared/api/queries';
import { ApiError } from '../../../shared/api/apiRequest';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, values?: { keyword?: string }) =>
      values?.keyword ? `${key}:${values.keyword}` : key,
  }),
}));
jest.mock('../../../shared/api/queries', () => ({
  saveProfileKeywords: jest.fn(),
}));
const save = jest.mocked(saveProfileKeywords);

beforeEach(() => jest.resetAllMocks());

test('adds and deletes immediately using canonical server results', async () => {
  save.mockResolvedValueOnce(['old', 'react']).mockResolvedValueOnce(['react']);
  render(<ProfileKeywords initialKeywords="old" />);
  fireEvent.click(screen.getByLabelText('profileKeywords.openAdd'));
  fireEvent.change(screen.getByLabelText('profileKeywords.newKeyword'), {
    target: { value: ' React ' },
  });
  fireEvent.click(screen.getByLabelText('profileKeywords.add'));
  expect(save).toHaveBeenCalledWith(['old', 'React']);
  expect(await screen.findByText('react')).toBeInTheDocument();
  expect(screen.getByRole('status')).not.toHaveClass('error');
  fireEvent.click(screen.getByLabelText('profileKeywords.delete:old'));
  await waitFor(() => expect(save).toHaveBeenLastCalledWith(['react']));
  await waitFor(() => expect(screen.queryByText('old')).not.toBeInTheDocument());
});

test('adds multiple comma and whitespace separated keywords in one save', async () => {
  save.mockResolvedValueOnce(['old', 'php', 'react', 'java']);
  render(<ProfileKeywords initialKeywords="old" />);
  fireEvent.click(screen.getByLabelText('profileKeywords.openAdd'));
  fireEvent.change(screen.getByLabelText('profileKeywords.newKeyword'), {
    target: { value: ' , php, react java  ' },
  });
  fireEvent.click(screen.getByLabelText('profileKeywords.add'));
  expect(save).toHaveBeenCalledTimes(1);
  expect(save).toHaveBeenCalledWith(['old', 'php', 'react', 'java']);
  expect(await screen.findByText('java')).toBeInTheDocument();
  expect(screen.getByText('php')).toBeInTheDocument();
  expect(screen.getByText('react')).toBeInTheDocument();
  expect(screen.queryByLabelText('profileKeywords.newKeyword')).not.toBeInTheDocument();
});

test('serializes operations and retains persisted state on failure', async () => {
  let reject!: (error: Error) => void;

  save.mockReturnValue(
    new Promise((_, fail) => {
      reject = fail;
    })
  );
  render(<ProfileKeywords initialKeywords="one, two" />);
  fireEvent.keyDown(screen.getByLabelText('profileKeywords.reorder:one'), { key: 'ArrowRight' });
  expect(save).toHaveBeenCalledWith(['two', 'one']);
  expect(screen.getByLabelText('profileKeywords.delete:two')).toBeDisabled();
  expect(screen.getByLabelText('profileKeywords.openAdd')).toBeDisabled();
  reject(new Error('offline'));
  expect(await screen.findByRole('alert')).toHaveTextContent('profileKeywords.saveError');
  expect(screen.getByRole('alert')).toHaveClass('error');
  expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
    'one',
    'two',
    '',
  ]);
});

test('reorder help precedes the list and the add action is its final non-draggable item', () => {
  render(<ProfileKeywords initialKeywords="one,two" />);
  const help = screen.getByText('profileKeywords.help');
  const reorderHelp = screen.getByText('profileKeywords.reorderHelp');
  const list = screen.getByRole('list', { name: 'profileKeywords.label' });
  const add = screen.getByLabelText('profileKeywords.openAdd');
  const addItem = add.closest('li');

  expect(help.nextElementSibling).toBe(reorderHelp);
  expect(reorderHelp.nextElementSibling).toBe(list);
  expect(list.lastElementChild).toBe(addItem);
  expect(addItem).not.toHaveAttribute('data-keyword-index');
  expect(addItem).not.toHaveAttribute('tabindex');
  expect(add).toHaveClass('min-h-11', 'min-w-11');
  expect(add).toBeEnabled();
  expect(screen.getAllByLabelText('profileKeywords.openAdd')).toHaveLength(1);
});

test('chip actions use a circle icon and reveal on hover or focus without leaving the tab order', () => {
  render(<ProfileKeywords initialKeywords="one" />);
  const chip = screen.getByText('one').closest('li');
  const move = screen.getByLabelText('profileKeywords.reorder:one');
  const remove = screen.getByLabelText('profileKeywords.delete:one');

  expect(remove.querySelector('svg[data-icon="circle-xmark"]')).toHaveAttribute(
    'aria-hidden',
    'true'
  );
  expect(remove).not.toHaveTextContent('×');
  for (const action of [move, remove]) {
    expect(action).toHaveClass('opacity-0', 'pointer-events-none');
    expect(action).toHaveClass('group-hover:opacity-100', 'group-focus-within:opacity-100');
    expect(action).not.toHaveAttribute('tabindex', '-1');
  }
  fireEvent.click(screen.getByText('one'));
  expect(chip).toHaveFocus();
  move.focus();
  expect(move).toHaveFocus();
});

test('pointer drag feedback clears on release, cancellation and lost capture', () => {
  const pointerEvent = window.PointerEvent;

  window.PointerEvent = MouseEvent as typeof PointerEvent;
  render(<ProfileKeywords initialKeywords="one" />);
  const chip = screen.getByText('one').closest('li');
  const move = screen.getByLabelText('profileKeywords.reorder:one');

  move.setPointerCapture = jest.fn();
  const elementFromPoint = document.elementFromPoint;

  document.elementFromPoint = jest.fn().mockReturnValue(chip);
  for (const end of ['pointerUp', 'pointerCancel', 'lostPointerCapture'] as const) {
    fireEvent.pointerDown(move, { button: 0, pointerId: 1 });
    expect(chip).toHaveClass('dragging');
    fireEvent[end](move, { pointerId: 1 });
    expect(chip).not.toHaveClass('dragging');
  }
  document.elementFromPoint = elementFromPoint;
  window.PointerEvent = pointerEvent;
});

test.each(['', ', , ', '#topic', 'php, hello!', 'a'.repeat(101)])(
  'rejects invalid keyword %s without saving',
  (value) => {
    render(<ProfileKeywords initialKeywords="old" />);
    fireEvent.click(screen.getByLabelText('profileKeywords.openAdd'));
    fireEvent.change(screen.getByLabelText('profileKeywords.newKeyword'), { target: { value } });
    fireEvent.click(screen.getByLabelText('profileKeywords.add'));
    expect(screen.getByRole('alert')).toHaveTextContent('profileKeywords.invalid');
    expect(save).not.toHaveBeenCalled();
  }
);

test('disables the visible add action at 20 keywords without opening the form', () => {
  render(
    <ProfileKeywords initialKeywords={Array.from({ length: 20 }, (_, i) => `word${i}`).join(',')} />
  );

  const add = screen.getByLabelText('profileKeywords.openAdd');

  expect(add).toBeVisible();
  expect(add).toBeDisabled();
  expect(add).toHaveClass('min-h-11', 'min-w-11');
  expect(screen.getByRole('list').lastElementChild).toBe(add.closest('li'));
  fireEvent.click(add);
  expect(screen.queryByLabelText('profileKeywords.newKeyword')).not.toBeInTheDocument();
  expect(save).not.toHaveBeenCalled();
});

test('enforces the aggregate length limit', () => {
  render(
    <ProfileKeywords
      initialKeywords={Array.from({ length: 5 }, (_, i) => `${i}${'a'.repeat(98)}`).join(',')}
    />
  );
  fireEvent.click(screen.getByLabelText('profileKeywords.openAdd'));
  fireEvent.change(screen.getByLabelText('profileKeywords.newKeyword'), {
    target: { value: 'additional' },
  });
  fireEvent.click(screen.getByLabelText('profileKeywords.add'));
  expect(screen.getByRole('alert')).toHaveTextContent('profileKeywords.tooLong');
  expect(save).not.toHaveBeenCalled();
});

test('multiple additions exceeding the limit leave the saved chips and draft intact', () => {
  render(
    <ProfileKeywords initialKeywords={Array.from({ length: 19 }, (_, i) => `word${i}`).join(',')} />
  );
  fireEvent.click(screen.getByLabelText('profileKeywords.openAdd'));
  fireEvent.change(screen.getByLabelText('profileKeywords.newKeyword'), {
    target: { value: 'php react' },
  });
  fireEvent.click(screen.getByLabelText('profileKeywords.add'));
  expect(screen.getByRole('alert')).toHaveTextContent('profileKeywords.tooMany');
  expect(screen.getByLabelText('profileKeywords.newKeyword')).toHaveValue('php react');
  expect(screen.getByText('word0')).toBeInTheDocument();
  expect(screen.queryByText('php')).not.toBeInTheDocument();
  expect(save).not.toHaveBeenCalled();
});

test('cancelling addition discards the draft without saving', () => {
  render(<ProfileKeywords initialKeywords="old" />);
  fireEvent.click(screen.getByLabelText('profileKeywords.openAdd'));
  fireEvent.change(screen.getByLabelText('profileKeywords.newKeyword'), {
    target: { value: 'draft' },
  });
  fireEvent.click(screen.getByLabelText('profileKeywords.cancel'));
  expect(screen.queryByLabelText('profileKeywords.newKeyword')).not.toBeInTheDocument();
  expect(screen.getByText('old')).toBeInTheDocument();
  expect(screen.queryByText('profileKeywords.generate')).not.toBeInTheDocument();
  expect(save).not.toHaveBeenCalled();
});

test('a server failure leaves the draft and persisted chips intact', async () => {
  save.mockRejectedValueOnce(new ApiError(400, 'api.error.server'));
  render(<ProfileKeywords initialKeywords="old" />);
  fireEvent.click(screen.getByLabelText('profileKeywords.openAdd'));
  fireEvent.change(screen.getByLabelText('profileKeywords.newKeyword'), {
    target: { value: 'new other' },
  });
  fireEvent.click(screen.getByLabelText('profileKeywords.add'));
  expect(await screen.findByRole('alert')).toHaveTextContent('profileKeywords.saveError');
  expect(screen.getByLabelText('profileKeywords.newKeyword')).toHaveValue('new other');
  expect(screen.getByText('old')).toBeInTheDocument();
});
