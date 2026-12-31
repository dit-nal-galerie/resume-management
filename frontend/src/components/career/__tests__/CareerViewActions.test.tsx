import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import CareerEntryFiles from '../CareerEntryFiles';
import { deleteCareerFile, listCareerFiles, reorderCareerFiles } from '../../../shared/api/queries';
import { recheckSession } from '../../../shared/auth/sessionChanges';
import { ApiError } from '../../../shared/api/apiRequest';
import de from '../../../utils/i18n/locales/de/translation.json';
import en from '../../../utils/i18n/locales/en/translation.json';

jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
jest.mock('../../../shared/auth/sessionIdentity', () => ({
  useSessionIdentity: () => 42,
  useSessionSid: () => 'sid',
  useVerifiedSessionGeneration: () => 0,
}));
jest.mock('../../../shared/auth/sessionChanges', () => ({
  sessionGeneration: () => 0,
  recheckSession: jest.fn(),
}));
jest.mock('../../../shared/api/queries', () => ({
  listCareerFiles: jest.fn(),
  deleteCareerFile: jest.fn(),
  reorderCareerFiles: jest.fn(),
  downloadCareerFile: jest.fn().mockResolvedValue(new Blob(['pdf'])),
}));

const files = [
  { id: 1, name: 'one.pdf', mime: 'application/pdf', size: 1, displayOrder: 0, revision: 1 },
  { id: 2, name: 'two.pdf', mime: 'application/pdf', size: 1, displayOrder: 1, revision: 2 },
];

beforeEach(() => {
  jest.clearAllMocks();
  (listCareerFiles as jest.Mock).mockResolvedValue(files);
  URL.createObjectURL = jest.fn(() => 'blob:pdf');
  URL.revokeObjectURL = jest.fn();
});

it('keeps preview, offers keyboard and touch actions, and never saves on hover', async () => {
  const user = userEvent.setup();

  (reorderCareerFiles as jest.Mock).mockResolvedValue(undefined);
  (deleteCareerFile as jest.Mock).mockResolvedValue(undefined);
  render(<CareerEntryFiles type="education" id={7} />);
  const preview = await screen.findByRole('button', { name: 'careerFiles.preview one.pdf' });

  fireEvent.mouseOver(preview);
  expect(deleteCareerFile).not.toHaveBeenCalled();
  expect(reorderCareerFiles).not.toHaveBeenCalled();
  expect(screen.getByRole('button', { name: 'careerFiles.moveLeft one.pdf' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'careerFiles.moveRight two.pdf' })).toBeDisabled();
  preview.focus();
  await user.keyboard('{Enter}');
  expect(await screen.findByRole('dialog', { name: 'one.pdf' })).toBeInTheDocument();
  await user.keyboard('{Escape}');
  const right = screen.getByRole('button', { name: 'careerFiles.moveRight one.pdf' });

  right.focus();
  await user.keyboard('{Enter}');
  await waitFor(() =>
    expect(reorderCareerFiles).toHaveBeenCalledWith('education', 7, [files[1], files[0]], 42, 'sid')
  );
  await waitFor(() => expect(right).toBeEnabled());
  const remove = screen.getByRole('button', { name: 'careerFiles.deleteFile two.pdf' });

  fireEvent.touchStart(remove);
  fireEvent.touchEnd(remove);
  fireEvent.click(remove);
  await waitFor(() =>
    expect(deleteCareerFile).toHaveBeenCalledWith('education', 7, 2, 42, files, 'sid')
  );
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(within(preview).queryByRole('button')).not.toBeInTheDocument();
});

it('rechecks the session on an identity conflict without retrying the mutation', async () => {
  (deleteCareerFile as jest.Mock).mockRejectedValue(
    new ApiError(409, 'backend.error.conflict.sessionChanged')
  );
  render(<CareerEntryFiles type="education" id={7} />);
  fireEvent.click(await screen.findByRole('button', { name: 'careerFiles.deleteFile one.pdf' }));
  await waitFor(() => expect(recheckSession).toHaveBeenCalledTimes(1));
  expect(deleteCareerFile).toHaveBeenCalledTimes(1);
  expect(listCareerFiles).toHaveBeenCalledTimes(1);
});

it('locks all mutation controls while a request is pending', async () => {
  let resolve!: () => void;

  (reorderCareerFiles as jest.Mock).mockReturnValue(
    new Promise<void>((done) => {
      resolve = done;
    })
  );
  render(<CareerEntryFiles type="education" id={7} />);
  const move = await screen.findByRole('button', { name: 'careerFiles.moveRight one.pdf' });

  fireEvent.click(move);
  expect(move).toBeDisabled();
  const remove = screen.getByRole('button', { name: 'careerFiles.deleteFile two.pdf' });

  expect(remove).toBeDisabled();
  fireEvent.click(remove);
  expect(deleteCareerFile).not.toHaveBeenCalled();
  resolve();
  await waitFor(() => expect(remove).toBeEnabled());
});

it('provides action labels in both supported languages', () => {
  for (const locale of [de, en]) {
    for (const key of ['deleteFile', 'moveLeft', 'moveRight'] as const) {
      expect(locale.careerFiles[key]).toBeTruthy();
    }
  }
});

it('disables operations on an unknown result until a snapshot can be reloaded', async () => {
  (deleteCareerFile as jest.Mock).mockRejectedValue(new Error('network'));
  (listCareerFiles as jest.Mock)
    .mockResolvedValueOnce(files)
    .mockRejectedValue(new Error('offline'));
  render(<CareerEntryFiles type="education" id={7} />);
  const remove = await screen.findByRole('button', { name: 'careerFiles.deleteFile one.pdf' });

  fireEvent.click(remove);
  expect(await screen.findByRole('alert')).toHaveTextContent('careerFiles.error');
  await waitFor(() => expect(remove).toBeDisabled());
  expect(screen.getByRole('button', { name: 'careerFiles.preview one.pdf' })).toBeInTheDocument();
});

it('reports a stale snapshot and reloads without optimistic changes', async () => {
  (reorderCareerFiles as jest.Mock).mockRejectedValue(new ApiError(409, 'stale'));
  render(<CareerEntryFiles type="education" id={7} />);
  fireEvent.click(await screen.findByRole('button', { name: 'careerFiles.moveRight one.pdf' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('careerFiles.conflict');
  await waitFor(() => expect(listCareerFiles).toHaveBeenCalledTimes(2));
  expect(screen.getAllByRole('button', { name: /^careerFiles.preview/ })[0]).toHaveAccessibleName(
    'careerFiles.preview one.pdf'
  );
});
