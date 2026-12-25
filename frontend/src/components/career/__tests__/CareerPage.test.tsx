import React from 'react';
import { render, screen, within } from '@testing-library/react';
import CareerPage from '../CareerPage';
import { useCareer } from '../useCareer';

jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
jest.mock('../useCareer');

it('displays an em dash for an empty end date', () => {
  (useCareer as jest.Mock).mockImplementation((type: string) => ({
    query: {
      isSuccess: true,
      data:
        type === 'education'
          ? [{ id: 1, category: 'Schule', institution: 'School', end_date: null }]
          : [],
    },
    mutation: {},
    error: false,
    clearError: jest.fn(),
  }));
  render(<CareerPage />);
  const entry = screen.getByText('School').closest('li');

  expect(entry).not.toBeNull();
  expect(within(entry as HTMLElement).getAllByText('—').length).toBeGreaterThan(0);
  expect(
    within(entry as HTMLElement).getByText(/career.fields.end_date/).parentElement
  ).toHaveTextContent('career.fields.end_date: —');
});
