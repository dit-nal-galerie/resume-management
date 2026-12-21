import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ProfilePhoto from '../ProfilePhoto';
import i18n from '../../../utils/i18n/i18n';
import {
  deleteProfilePhoto,
  getProfilePhoto,
  uploadProfilePhoto,
} from '../../../shared/api/queries';

jest.mock('../../../shared/api/queries', () => ({
  getProfilePhoto: jest.fn(),
  uploadProfilePhoto: jest.fn(),
  deleteProfilePhoto: jest.fn(),
}));

beforeEach(async () => {
  await i18n.changeLanguage('de');
  (getProfilePhoto as jest.Mock).mockResolvedValue(null);
  (uploadProfilePhoto as jest.Mock).mockResolvedValue(undefined);
  (deleteProfilePhoto as jest.Mock).mockResolvedValue(undefined);
  URL.createObjectURL = jest.fn(() => 'blob:photo');
  URL.revokeObjectURL = jest.fn();
});

it('uploads, previews and deletes a photo', async () => {
  const { unmount } = render(<ProfilePhoto />);
  const input = await screen.findByLabelText('Profilfoto auswählen');

  await waitFor(() => expect(input).not.toBeDisabled());
  const file = new File(['image'], 'photo.png', { type: 'image/png' });

  fireEvent.change(input, { target: { files: [file] } });
  expect(await screen.findByAltText('Aktuelles Profilfoto')).toHaveAttribute('src', 'blob:photo');
  expect(uploadProfilePhoto).toHaveBeenCalledWith(file);
  fireEvent.click(screen.getByRole('button', { name: 'Profilfoto löschen' }));
  expect(await screen.findByText('Kein Profilfoto vorhanden.')).toBeInTheDocument();
  expect(deleteProfilePhoto).toHaveBeenCalled();
  unmount();
  expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:photo');
});

it('opens an existing photo with the keyboard and closes the preview', async () => {
  (getProfilePhoto as jest.Mock).mockResolvedValue(new Blob(['x'], { type: 'image/png' }));
  const user = userEvent.setup();

  render(<ProfilePhoto />);
  const open = await screen.findByRole('button', { name: 'Profilfoto vergrößern' });

  open.focus();
  await user.keyboard('{Enter}');
  const dialog = await screen.findByRole('dialog', { name: 'Profilfoto in Großansicht' });

  expect(within(dialog).getByAltText('Aktuelles Profilfoto')).toHaveAttribute('src', 'blob:photo');
  await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true));
  await user.keyboard('{Escape}');
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  await waitFor(() => expect(open).toHaveFocus());
  await user.click(open);
  await user.click(await screen.findByRole('button', { name: 'Schließen' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
});

it('does not offer a preview when no photo exists', async () => {
  render(<ProfilePhoto />);
  await screen.findByText('Kein Profilfoto vorhanden.');
  expect(screen.queryByRole('button', { name: 'Profilfoto vergrößern' })).not.toBeInTheDocument();
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

it('rejects invalid files without uploading', async () => {
  render(<ProfilePhoto />);
  const input = screen.getByLabelText('Profilfoto auswählen');

  await waitFor(() => expect(input).not.toBeDisabled());
  (uploadProfilePhoto as jest.Mock).mockClear();
  fireEvent.change(input, {
    target: { files: [new File(['x'], 'bad.pdf', { type: 'application/pdf' })] },
  });
  expect(screen.getByRole('alert')).toHaveTextContent('Bitte ein JPEG');
  expect(uploadProfilePhoto).not.toHaveBeenCalled();
});

it('accepts a photo of exactly 5 MiB', async () => {
  render(<ProfilePhoto />);
  const input = screen.getByLabelText('Profilfoto auswählen');

  await waitFor(() => expect(input).not.toBeDisabled());
  (uploadProfilePhoto as jest.Mock).mockClear();
  const file = new File([new Uint8Array(5 * 1024 * 1024)], 'photo.png', { type: 'image/png' });

  fireEvent.change(input, { target: { files: [file] } });
  await waitFor(() => expect(uploadProfilePhoto).toHaveBeenCalledWith(file));
  expect(await screen.findByAltText('Aktuelles Profilfoto')).toBeInTheDocument();
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});

it('rejects a photo exceeding 5 MiB by one byte', async () => {
  render(<ProfilePhoto />);
  const input = screen.getByLabelText('Profilfoto auswählen');

  await waitFor(() => expect(input).not.toBeDisabled());
  (uploadProfilePhoto as jest.Mock).mockClear();
  const file = new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'photo.png', {
    type: 'image/png',
  });

  fireEvent.change(input, { target: { files: [file] } });
  expect(screen.getByRole('alert')).toHaveTextContent(
    'Das Bild muss größer als 0 und höchstens 5 MB groß sein.'
  );
  expect(uploadProfilePhoto).not.toHaveBeenCalled();
});

it('preserves the photo when deletion fails', async () => {
  (getProfilePhoto as jest.Mock).mockResolvedValue(new Blob(['x'], { type: 'image/png' }));
  (deleteProfilePhoto as jest.Mock).mockRejectedValue(new Error('offline'));
  render(<ProfilePhoto />);
  fireEvent.click(await screen.findByRole('button', { name: 'Profilfoto löschen' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('nicht gelöscht');
  expect(screen.getByAltText('Aktuelles Profilfoto')).toBeInTheDocument();
});
