import React from 'react';
import { render, screen, within } from '@testing-library/react';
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

  it('renders the sticky full-width header and footer around document-flow content', () => {
    render(
      <MemoryRouter initialEntries={['/privacy']}>
        <AppLayout>Content</AppLayout>
      </MemoryRouter>
    );

    const header = screen.getByRole('banner');
    const footer = screen.getByRole('contentinfo');
    const main = screen.getByRole('main');

    expect(header).toHaveClass('sticky', 'top-0', 'w-full', 'p-2');
    expect(footer).toHaveClass('sticky', 'bottom-0', 'w-full', 'p-2');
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
    expect(main).not.toHaveClass('overflow-y-auto');
  });
});
