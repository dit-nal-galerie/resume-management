import React from 'react';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import CareerEntryFiles from '../CareerEntryFiles';
import { downloadCareerFile } from '../../../shared/api/queries';

jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
jest.mock('../../../shared/auth/sessionIdentity', () => ({
  useSessionIdentity: () => 1,
  useSessionSid: () => 'sid',
  useVerifiedSessionGeneration: () => 0,
}));
jest.mock('../../../shared/auth/sessionChanges', () => ({ sessionGeneration: () => 0 }));
jest.mock('../../../shared/api/queries', () => ({ downloadCareerFile: jest.fn() }));
jest.mock('../useCareerFiles', () => ({
  useCareerFiles: () => ({
    files: [
      { id: 1, name: 'photo.png', mime: 'image/png', revision: 1 },
      { id: 2, name: 'document.pdf', mime: 'application/pdf', revision: 1 },
    ],
    busy: false,
    error: null,
    retry: jest.fn(),
    remove: jest.fn(),
    move: jest.fn(),
  }),
}));

it('opens an image by keyboard, closes with Escape, and keeps PDF lazy', async () => {
  const user = userEvent.setup();

  URL.createObjectURL = jest.fn(() => 'blob:photo');
  URL.revokeObjectURL = jest.fn();
  (downloadCareerFile as jest.Mock).mockResolvedValue(new Blob(['image'], { type: 'image/png' }));
  const { unmount } = render(<CareerEntryFiles type="education" id={7} />);
  const image = screen.getByRole('button', { name: 'careerFiles.preview photo.png' });

  await waitFor(() => expect(image.querySelector('img')).toHaveAttribute('src', 'blob:photo'));
  expect(downloadCareerFile).toHaveBeenCalledTimes(1);
  image.focus();
  await user.keyboard('{Enter}');
  const dialog = await screen.findByRole('dialog', { name: 'photo.png' });

  expect(within(dialog).getByAltText('photo.png')).toHaveAttribute('src', 'blob:photo');
  await user.keyboard('{Escape}');
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(downloadCareerFile).toHaveBeenCalledTimes(1);
  expect(screen.queryByText('careerFiles.download')).not.toBeInTheDocument();
  unmount();
  expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:photo');
});
