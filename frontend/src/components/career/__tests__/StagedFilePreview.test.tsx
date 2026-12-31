import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import StagedFilePreview from '../StagedFilePreview';

jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
jest.mock('../CareerPdfPreview', () => ({
  __esModule: true,
  default: ({ url, name }: { url: string; name: string }) => <div title={name} data-url={url} />,
}));

it('opens and closes a staged PDF without uploading and revokes its URL', () => {
  URL.createObjectURL = jest.fn(() => 'blob:staged');
  URL.revokeObjectURL = jest.fn();
  render(
    <StagedFilePreview file={new File(['%PDF-1.4'], 'new.pdf', { type: 'application/pdf' })} />
  );
  const button = screen.getByRole('button', { name: 'careerFiles.preview new.pdf' });

  expect(button).toHaveAttribute('aria-expanded', 'false');
  expect(button.querySelector('[data-icon="file-lines"]')).toBeInTheDocument();
  fireEvent.click(button);
  expect(screen.getByTitle('new.pdf')).toHaveAttribute('data-url', 'blob:staged');
  fireEvent.click(button);
  expect(screen.queryByTitle('new.pdf')).not.toBeInTheDocument();
  expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:staged');
});

it.each(['text/html', 'image/svg+xml'])('does not preview active %s content', (type) => {
  URL.createObjectURL = jest.fn();
  render(<StagedFilePreview file={new File(['<script>alert(1)</script>'], 'bad', { type })} />);
  fireEvent.click(screen.getByRole('button'));
  expect(screen.queryByTitle('bad')).not.toBeInTheDocument();
  expect(screen.queryByRole('img')).not.toBeInTheDocument();
  expect(URL.createObjectURL).not.toHaveBeenCalled();
});

it('passes HTML masquerading as PDF to the pixel renderer in a PDF-typed blob', () => {
  URL.createObjectURL = jest.fn(() => 'blob:spoof');
  render(
    <StagedFilePreview
      file={new File(['<script>alert(1)</script>'], 'bad.pdf', { type: 'application/pdf' })}
    />
  );
  fireEvent.click(screen.getByRole('button'));
  expect(screen.getByTitle('bad.pdf')).toHaveAttribute('data-url', 'blob:spoof');
  expect((URL.createObjectURL as jest.Mock).mock.calls[0][0].type).toBe('application/pdf');
});
