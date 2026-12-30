import React from 'react';
import { render, screen, within } from '@testing-library/react';
import CareerPage from '../CareerPage';

jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
jest.mock('../CareerEntryFiles', () => () => <div data-testid="thumbnails" />);
jest.mock('../useCareer', () => ({
  useCareer: (type: string) => ({
    query: {
      isSuccess: true,
      data:
        type === 'education'
          ? [
              {
                id: 1,
                category: 'Schule',
                institution: 'School',
                start_date: '2020-01-01',
                end_date: null,
              },
            ]
          : [],
    },
    mutation: {},
  }),
}));

it('places edit, add and delete after the read-only documents with accessible labels', () => {
  render(<CareerPage />);
  const item = screen.getByText('School').closest('li') as HTMLElement;
  const thumbnails = within(item).getByTestId('thumbnails');
  const buttons = within(item).getAllByRole('button');

  expect(buttons.map((button) => button.getAttribute('aria-label'))).toEqual([
    'career.edit School',
    'career.add School',
    'career.delete School',
  ]);
  expect(
    thumbnails.compareDocumentPosition(buttons[0]) & Node.DOCUMENT_POSITION_FOLLOWING
  ).toBeTruthy();
});
