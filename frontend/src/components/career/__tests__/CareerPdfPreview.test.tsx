import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import CareerPdfPreview from '../CareerPdfPreview';
import { getDocument } from 'pdfjs-dist';

jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
jest.mock('pdfjs-dist/build/pdf.worker.min.mjs?url', () => 'worker', { virtual: true });
jest.mock('pdfjs-dist', () => ({ GlobalWorkerOptions: {}, getDocument: jest.fn() }));

it('renders pages as canvas pixels, navigates and destroys the loading task', async () => {
  const cancel = jest.fn();
  const destroy = jest.fn();
  const getPage = jest.fn().mockResolvedValue({
    getViewport: () => ({ width: 100, height: 100 }),
    render: () => ({ promise: Promise.resolve(), cancel }),
  });

  (getDocument as jest.Mock).mockReturnValue({
    promise: Promise.resolve({ numPages: 2, getPage }),
    destroy,
  });
  const context = jest
    .spyOn(HTMLCanvasElement.prototype, 'getContext')
    .mockReturnValue({} as never);
  const { unmount } = render(<CareerPdfPreview url="blob:pdf" name="test.pdf" />);

  await screen.findByText('careerFiles.pdfNext');
  await waitFor(() => expect(getPage).toHaveBeenCalledWith(1));
  fireEvent.click(screen.getByText('careerFiles.pdfNext'));
  await waitFor(() => expect(getPage).toHaveBeenCalledWith(2));
  expect(getDocument).toHaveBeenCalledWith({
    url: 'blob:pdf',
    isEvalSupported: false,
    enableXfa: false,
  });
  expect(screen.queryByTitle('test.pdf')).not.toBeInTheDocument();
  unmount();
  expect(destroy).toHaveBeenCalled();
  context.mockRestore();
});

it('reports a malformed or password-protected PDF without embedding it', async () => {
  (getDocument as jest.Mock).mockReturnValue({
    promise: Promise.reject(new Error('Invalid PDF')),
    destroy: jest.fn(),
  });
  render(<CareerPdfPreview url="blob:bad" name="bad.pdf" />);
  expect(await screen.findByRole('alert')).toHaveTextContent('careerFiles.pdfError');
  expect(document.querySelector('iframe')).toBeNull();
});
