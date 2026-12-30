import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import FileUpload from '../FileUpload';
import i18n from '../../../utils/i18n/i18n';

beforeEach(async () => {
  await i18n.changeLanguage('en');
  URL.createObjectURL = jest.fn(() => 'blob:preview');
  URL.revokeObjectURL = jest.fn();
});

it('supports multiple files, optional title and cleans image previews', async () => {
  let finish!: () => void;
  const upload = jest.fn(
    () =>
      new Promise<void>((resolve) => {
        finish = resolve;
      })
  );
  const { unmount } = render(
    <FileUpload label="Attachments" multiple showTitle titleLabel="Title" onChange={upload} />
  );

  fireEvent.change(screen.getByLabelText(/Title/), { target: { value: 'Example' } });
  const files = [
    new File(['a'], 'a.png', { type: 'image/png' }),
    new File(['b'], 'b.pdf', { type: 'application/pdf' }),
  ];

  expect(screen.getByLabelText('Attachments')).toHaveAttribute('multiple');
  expect(document.querySelectorAll('input[type="file"]')).toHaveLength(1);
  fireEvent.change(screen.getByLabelText('Attachments'), { target: { files } });
  expect(upload).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Upload selected files' }));
  expect(upload).toHaveBeenCalledWith(files, 'Example');
  expect(await screen.findByAltText('File preview')).toHaveAttribute('src', 'blob:preview');
  finish();
  await waitFor(() => expect(screen.queryByAltText('File preview')).not.toBeInTheDocument());
  expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:preview');
  unmount();
});

it('forwards the single-file input ref, accept and description to the labeled control', () => {
  render(
    <FileUpload
      label="Photo"
      accept="image/png,image/jpeg"
      describedBy="photo-help"
      onChange={jest.fn()}
    />
  );
  const input = screen.getByLabelText('Photo') as HTMLInputElement;
  const click = jest.spyOn(input, 'click').mockImplementation(() => {});

  expect(input).toHaveAttribute('type', 'file');
  expect(input).toHaveAttribute('accept', 'image/png,image/jpeg');
  expect(input).toHaveAttribute('aria-describedby', 'photo-help');
  expect(input).not.toHaveAttribute('multiple');
  expect(document.querySelectorAll('input[type="file"]')).toHaveLength(1);
  fireEvent.click(screen.getByRole('button', { name: 'Add file' }));
  expect(click).toHaveBeenCalledTimes(1);
});

it('cancels a selection without invoking the upload and revokes its preview', async () => {
  const upload = jest.fn();

  render(<FileUpload label="Photo" onChange={upload} />);
  const input = screen.getByLabelText('Photo');

  fireEvent.change(input, {
    target: { files: [new File(['a'], 'a.png', { type: 'image/png' })] },
  });
  expect(await screen.findByAltText('File preview')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Cancel selection' }));
  expect(upload).not.toHaveBeenCalled();
  expect(screen.getByLabelText('Photo')).toBe(input);
  expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:preview');
});

it('reports a rejected upload and retains the selection', async () => {
  const upload = jest.fn().mockRejectedValue(new Error('offline'));

  render(<FileUpload label="Photo" onChange={upload} />);
  fireEvent.change(screen.getByLabelText('Photo'), {
    target: { files: [new File(['a'], 'a.png', { type: 'image/png' })] },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Upload selected files' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Upload failed');
  expect(screen.getByText('a.png')).toBeInTheDocument();
});

it.each([{ disabled: true }, { readOnly: true }])(
  'prevents selection in disabled/read-only mode',
  (props) => {
    render(
      <FileUpload
        label="Attachments"
        showTitle
        titleLabel="Title"
        onChange={jest.fn()}
        {...props}
      />
    );
    expect(screen.getByLabelText('Attachments')).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Add file' })).toBeDisabled();
    if (props.disabled) expect(screen.getByLabelText(/Title/)).toBeDisabled();
    else expect(screen.getByLabelText(/Title/)).toHaveAttribute('readonly');
  }
);
