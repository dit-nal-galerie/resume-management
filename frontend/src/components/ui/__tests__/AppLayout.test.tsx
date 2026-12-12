import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import AppLayout from '../AppLayout';
import i18n from 'utils/i18n/i18n';

jest.mock('../../../shared/api/queries', () => ({
  getUserAnredeAndName: jest.fn(() => new Promise(() => undefined)),
  logout: jest.fn(),
}));

describe('AppLayout', () => {
  beforeAll(async () => {
    await i18n.changeLanguage('de');
  });

  it('renders fixed shell regions around a keyboard-scrollable main region', () => {
    render(
      <MemoryRouter initialEntries={['/privacy']}>
        <AppLayout>Content</AppLayout>
      </MemoryRouter>
    );

    const header = screen.getByRole('banner');
    const footer = screen.getByRole('contentinfo');
    const main = screen.getByRole('main');

    expect(main.parentElement).toHaveClass('app-layout', 'flex', 'h-screen', 'overflow-hidden');
    expect(header).toHaveClass('shrink-0', 'w-full');
    expect(footer).toHaveClass('shrink-0', 'w-full');
    expect(footer).toHaveTextContent(`© ${new Date().getFullYear()}`);
    expect(within(footer).getByRole('link', { name: 'Datenschutz' })).toHaveAttribute(
      'href',
      '/privacy'
    );
    expect(within(footer).getByRole('link', { name: 'Impressum' })).toHaveAttribute(
      'href',
      '/impressum'
    );
    for (const link of within(footer).getAllByRole('link')) {
      expect(link).toHaveClass('min-w-11', 'min-h-11');
    }
    expect(main).toHaveTextContent('Content');
    expect(main).toHaveClass('min-h-0', 'min-w-0', 'flex-1', 'overflow-y-auto');
    expect(main).toHaveAttribute('tabindex', '0');
  });

  it('returns the main region to the top on navigation', () => {
    render(
      <MemoryRouter initialEntries={['/privacy']}>
        <AppLayout>Content</AppLayout>
      </MemoryRouter>
    );

    const main = screen.getByRole('main');

    main.scrollTop = 300;
    fireEvent.click(screen.getByRole('link', { name: 'Impressum' }));
    expect(main.scrollTop).toBe(0);
  });
});
