import React from 'react';
import { render, screen } from '@testing-library/react';
import { FormField } from '../FormField';
import SectionCard from '../SectionCard';

describe('FormField', () => {
  it('associates labels, hints and errors with the control', () => {
    const { rerender } = render(
      <FormField htmlFor="email" label="Email" hint="Hint" error="Invalid">
        <input id="email" aria-describedby="existing" />
      </FormField>
    );
    const input = screen.getByLabelText('Email');

    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAttribute('aria-describedby', 'existing email-hint email-error');
    expect(screen.getByRole('alert')).toHaveTextContent('Invalid');

    rerender(
      <FormField htmlFor="email" label="Email" hint="Hint">
        <input id="email" aria-describedby="existing" />
      </FormField>
    );
    expect(input).not.toHaveAttribute('aria-invalid');
    expect(input).toHaveAttribute('aria-describedby', 'existing email-hint');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('supports the existing errors map and select controls', () => {
    render(
      <FormField htmlFor="status" label="Status" errors={{ status: 'Required' }}>
        <select id="status">
          <option>New</option>
        </select>
      </FormField>
    );
    expect(screen.getByLabelText('Status')).toHaveAttribute('aria-describedby', 'status-error');
    expect(screen.getByRole('alert')).toHaveTextContent('Required');
  });

  it('leaves other children and the control’s own invalid state intact', () => {
    render(
      <FormField htmlFor="email" label="Email">
        <input id="email" aria-invalid="grammar" />
        <span id="note">Optional note</span>
        {'Additional text'}
      </FormField>
    );

    expect(screen.getByLabelText('Email')).toHaveAttribute('aria-invalid', 'grammar');
    expect(screen.getByText('Optional note')).not.toHaveAttribute('aria-invalid');
    expect(screen.getByText('Additional text')).toBeVisible();
  });
});

it('renders section card contents', () => {
  render(<SectionCard className="max-w-md">Content</SectionCard>);
  expect(screen.getByText('Content')).toHaveClass('max-w-md', 'border');
});
