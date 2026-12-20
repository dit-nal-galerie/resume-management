import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { Company } from '../../../../../interfaces';
import CompanySelectModal from '../CompanySelectModal';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

const companies: Company[] = [
  {
    companyId: 1,
    name: 'Analytical Engines',
    city: 'London',
    street: '',
    houseNumber: '',
    postalCode: '',
    isRecruter: false,
    ref: null,
  },
  {
    companyId: 2,
    name: 'Computing Works',
    city: 'Berlin',
    street: '',
    houseNumber: '',
    postalCode: '',
    isRecruter: false,
    ref: null,
  },
];

describe('CompanySelectModal', () => {
  it('selects the company associated with the chosen row', () => {
    const onSelect = jest.fn();

    render(
      <CompanySelectModal isOpen onClose={jest.fn()} companies={companies} onSelect={onSelect} />
    );

    const dialog = screen.getByRole('dialog', { name: 'company.select.title' });
    const rows = within(dialog).getAllByRole('listitem');

    expect(rows[0]).toHaveTextContent('Analytical Engines (London)');
    expect(rows[1]).toHaveTextContent('Computing Works (Berlin)');
    fireEvent.click(within(rows[1]).getByRole('button', { name: 'company.select.choose' }));
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledWith(companies[1]);
  });

  it('closes an empty selection using the persistent action', () => {
    const onClose = jest.fn();

    render(<CompanySelectModal isOpen onClose={onClose} companies={[]} onSelect={jest.fn()} />);

    expect(screen.queryAllByRole('listitem')).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: 'common.close' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
