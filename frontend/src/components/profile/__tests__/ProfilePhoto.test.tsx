import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import ProfilePhoto from '../ProfilePhoto';
import { useProfilePhoto } from '../useProfilePhoto';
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

function Harness() {
  const photo = useProfilePhoto();

  return (
    <>
      <ProfilePhoto photo={photo} />
      <button onClick={() => void photo.save()}>Save form</button>
    </>
  );
}

beforeEach(async () => {
  jest.clearAllMocks();
  await i18n.changeLanguage('de');
  (getProfilePhoto as jest.Mock).mockResolvedValue(null);
  (uploadProfilePhoto as jest.Mock).mockResolvedValue(undefined);
  (deleteProfilePhoto as jest.Mock).mockResolvedValue(undefined);
  URL.createObjectURL = jest.fn(() => 'blob:photo');
  URL.revokeObjectURL = jest.fn();
});

it('stages and previews one photo without mutations until form save', async () => {
  const { unmount } = render(<Harness />);
  const input = screen.getByLabelText('Profilfoto auswählen');

  await waitFor(() => expect(input).not.toBeDisabled());
  const file = new File(['image'], 'photo.png', { type: 'image/png' });

  fireEvent.change(input, { target: { files: [file] } });
  expect(await screen.findByAltText('Aktuelles Profilfoto')).toHaveAttribute('src', 'blob:photo');
  expect(input).not.toHaveAttribute('multiple');
  expect(uploadProfilePhoto).not.toHaveBeenCalled();
  expect(
    screen.queryByRole('button', { name: 'Ausgewählte Dateien hochladen' })
  ).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Save form' }));
  await waitFor(() => expect(uploadProfilePhoto).toHaveBeenCalledWith(file));
  unmount();
  expect(URL.revokeObjectURL).toHaveBeenCalled();
});

it('stages deletion of an existing photo', async () => {
  (getProfilePhoto as jest.Mock).mockResolvedValue(new Blob(['x'], { type: 'image/png' }));
  render(<Harness />);
  fireEvent.click(await screen.findByRole('button', { name: 'Profilfoto löschen' }));
  expect(deleteProfilePhoto).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Save form' }));
  await waitFor(() => expect(deleteProfilePhoto).toHaveBeenCalledTimes(1));
});

it('rejects invalid files without uploading', async () => {
  render(<Harness />);
  const input = screen.getByLabelText('Profilfoto auswählen');

  await waitFor(() => expect(input).not.toBeDisabled());
  fireEvent.change(input, {
    target: { files: [new File(['x'], 'bad.pdf', { type: 'application/pdf' })] },
  });
  expect(screen.getByRole('alert')).toHaveTextContent('Bitte ein JPEG');
  expect(uploadProfilePhoto).not.toHaveBeenCalled();
});
