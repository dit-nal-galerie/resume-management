import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import StagedFilePreview from '../StagedFilePreview';

jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

it('opens and closes a staged PDF without uploading and revokes its URL', () => {
  URL.createObjectURL = jest.fn(() => 'blob:staged');
  URL.revokeObjectURL = jest.fn();
  render(<StagedFilePreview file={new File(['pdf'], 'new.pdf', { type: 'application/pdf' })} />);
  const button = screen.getByRole('button', { name: 'careerFiles.preview new.pdf' });

  expect(button).toHaveAttribute('aria-expanded', 'false');
  expect(button.querySelector('[data-icon="file-lines"]')).toBeInTheDocument();
  fireEvent.click(button);
  expect(screen.getByTitle('new.pdf')).toHaveAttribute('src', 'blob:staged');
  fireEvent.click(button);
  expect(screen.queryByTitle('new.pdf')).not.toBeInTheDocument();
  expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:staged');
});
