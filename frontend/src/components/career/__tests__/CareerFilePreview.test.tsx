import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import CareerFilePreview from '../CareerFilePreview';
import { downloadCareerFile } from '../../../shared/api/queries';

jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
jest.mock('../../../shared/api/queries', () => ({ downloadCareerFile: jest.fn() }));
jest.mock('../../ui/Modal', () => ({
  __esModule: true,
  default: ({
    isOpen,
    onClose,
    children,
  }: {
    isOpen: boolean;
    onClose: () => void;
    children: React.ReactNode;
  }) =>
    isOpen ? (
      <div>
        <button onClick={onClose}>close</button>
        {children}
      </div>
    ) : null,
}));

it('loads a thumbnail once and reuses it in the preview until unmount', async () => {
  (downloadCareerFile as jest.Mock).mockResolvedValue(new Blob(['image'], { type: 'image/png' }));
  URL.createObjectURL = jest.fn(() => 'blob:career');
  URL.revokeObjectURL = jest.fn();
  const { unmount } = render(
    <CareerFilePreview
      file={{ id: 2, name: 'file.png', mime: 'image/png', size: 5, revision: 1, displayOrder: 0 }}
      type="education"
      entryId={7}
      identity={1}
    />
  );

  await waitFor(() => expect(downloadCareerFile).toHaveBeenCalledTimes(1));
  fireEvent.click(screen.getByRole('button', { name: 'careerFiles.preview file.png' }));
  expect(await screen.findByAltText('file.png')).toHaveAttribute('src', 'blob:career');
  expect(downloadCareerFile).toHaveBeenCalledWith('education', 7, 2, 1);
  fireEvent.click(screen.getByRole('button', { name: 'close' }));
  expect(URL.revokeObjectURL).not.toHaveBeenCalled();
  unmount();
  await waitFor(() => expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:career'));
});

it('does not create an object URL when the request resolves after unmount', async () => {
  let resolve!: (blob: Blob) => void;

  (downloadCareerFile as jest.Mock).mockReturnValue(new Promise<Blob>((done) => (resolve = done)));
  URL.createObjectURL = jest.fn();
  const { unmount } = render(
    <CareerFilePreview
      file={{ id: 2, name: 'file.png', mime: 'image/png', size: 5, revision: 1, displayOrder: 0 }}
      type="education"
      entryId={7}
      identity={1}
    />
  );

  unmount();
  resolve(new Blob(['image']));
  await Promise.resolve();
  expect(URL.createObjectURL).not.toHaveBeenCalled();
});
