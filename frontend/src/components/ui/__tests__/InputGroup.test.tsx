import React, { createRef } from 'react';
import { render, screen } from '@testing-library/react';
import InputGroup from '../InputGroup';
import '../../../utils/i18n/i18n';

it('forwards the native disabled state and ref to the labeled input', () => {
  const ref = createRef<HTMLInputElement>();
  const { rerender } = render(<InputGroup label="Document" isDisabled ref={ref} />);
  const input = screen.getByLabelText('Document');

  expect(input).toBeDisabled();
  expect(ref.current).toBe(input);
  rerender(<InputGroup label="Document" isDisabled={false} ref={ref} />);
  expect(screen.getByLabelText('Document')).toBeEnabled();
});

it('associates distinct labels with multiple inputs', () => {
  render(
    <>
      <InputGroup label="Attachment" type="file" />
      <InputGroup label="Title" />
    </>
  );

  expect(screen.getByLabelText('Attachment')).toHaveAttribute('type', 'file');
  expect(screen.getByLabelText('Title')).toHaveProperty('type', 'text');
  expect(screen.getByLabelText('Attachment').id).not.toBe(screen.getByLabelText('Title').id);
});

it('does not apply full-width control styles to a visually hidden input', () => {
  render(<InputGroup label="Attachment" type="file" visuallyHidden />);
  const input = screen.getByLabelText('Attachment');

  expect(input).toHaveClass('sr-only');
  expect(input).not.toHaveClass('w-full', 'min-h-11');
});
