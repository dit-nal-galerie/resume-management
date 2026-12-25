import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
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

  it('renders the sticky full-width header and footer around the central scroller', () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter initialEntries={['/privacy']}>
          <AppLayout>Content</AppLayout>
        </MemoryRouter>
      </QueryClientProvider>
    );

    const header = screen.getByRole('banner');
    const footer = screen.getByRole('contentinfo');
    const main = screen.getByRole('main');

    expect(header).toHaveClass('sticky', 'top-0', 'w-full', 'p-2', 'rounded-lg');
    expect(footer).toHaveClass('sticky', 'bottom-0', 'w-full', 'p-2', 'rounded-lg');
    expect(main).toHaveClass('overflow-y-auto', 'h-full', 'rounded-[inherit]');
    expect(main.parentElement).toHaveClass(
      'rounded-lg',
      'border',
      'bg-gray-50',
      'flex-1',
      'min-h-0',
      'overflow-hidden'
    );
    expect(main).toHaveAttribute('tabindex', '0');
    expect(main.parentElement?.parentElement).toHaveClass(
      'gap-1',
      'bg-gray-200',
      'p-2',
      'overflow-hidden'
    );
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
  });

  it('setzt beim Seitenwechsel die Position des Inhaltsbereichs zurück', () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter initialEntries={['/privacy']}>
          <AppLayout>Content</AppLayout>
        </MemoryRouter>
      </QueryClientProvider>
    );
    const main = screen.getByRole('main');

    main.scrollTop = 100;
    fireEvent.click(screen.getByRole('link', { name: 'Impressum' }));
    expect(main.scrollTop).toBe(0);
  });
});
