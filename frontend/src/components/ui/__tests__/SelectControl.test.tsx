import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';

import SelectControl from '../SelectControl';

describe('SelectControl', () => {
  it('keeps a labelled native select with a decorative, non-interactive indicator', () => {
    const onChange = jest.fn();

    render(
      <label htmlFor="status">
        Status
        <SelectControl id="status" value="new" onChange={onChange} className="pr-8">
          <option value="new">New</option>
          <option value="invited">Invited to meeting</option>
        </SelectControl>
      </label>
    );

    const select = screen.getByRole('combobox', { name: 'Status' }) as HTMLSelectElement;
    const indicator = select.parentElement?.querySelector('svg');

    expect(select.tagName).toBe('SELECT');
    expect(select).toHaveClass('appearance-none', 'pr-8');
    expect(select.options).toHaveLength(2);
    expect(indicator).toHaveAttribute('aria-hidden', 'true');
    expect(indicator).toHaveClass('pointer-events-none');

    fireEvent.change(select, { target: { value: 'invited' } });
    expect(onChange).toHaveBeenCalled();
  });

  it('uses compact padding for the header selector without changing its native semantics', () => {
    render(
      <label htmlFor="language">
        Language
        <SelectControl id="language" compact value="de" onChange={jest.fn()}>
          <option value="de">German</option>
          <option value="en">English</option>
        </SelectControl>
      </label>
    );

    const select = screen.getByRole('combobox', { name: 'Language' });

    expect(select).toHaveClass('appearance-none', 'pl-2', 'pr-8');
    expect(select.tagName).toBe('SELECT');
  });
});
