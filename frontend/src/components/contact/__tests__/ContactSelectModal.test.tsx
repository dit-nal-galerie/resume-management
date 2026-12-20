import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { Contact } from '../../../../../interfaces/Contact';
import ContactSelectModal from '../ContactSelectModal';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

const contact: Contact = {
  contactid: 1,
  vorname: 'Ada',
  name: 'Lovelace',
  email: 'ada@example.com',
  anrede: 0,
  company: 0,
  ref: 0,
};

describe('ContactSelectModal', () => {
  it('renders contacts as selectable buttons and passes the selected contact', () => {
    const onSelect = jest.fn();
    const unnamed = { ...contact, contactid: 2, vorname: '', name: '', email: '' };

    render(
      <ContactSelectModal
        isOpen
        onClose={jest.fn()}
        contacts={[contact, unnamed]}
        onSelect={onSelect}
      />
    );

    const dialog = screen.getByRole('dialog', { name: 'resumeEdit.selectContact' });
    const named = within(dialog).getByRole('button', { name: 'Ada Lovelace' });
    const fallback = within(dialog).getByRole('button', {
      name: 'resumeEdit.contactWithoutName',
    });

    expect(named).toHaveAttribute('title', 'ada@example.com');
    expect(fallback).toHaveAttribute('title', '');
    expect(within(dialog).queryByText('contact.noContacts')).not.toBeInTheDocument();
    fireEvent.click(named);
    fireEvent.click(fallback);
    expect(onSelect).toHaveBeenNthCalledWith(1, contact);
    expect(onSelect).toHaveBeenNthCalledWith(2, unnamed);
  });

  it('shows the empty state and closes via the persistent action', () => {
    const onClose = jest.fn();

    render(<ContactSelectModal isOpen onClose={onClose} contacts={[]} onSelect={jest.fn()} />);

    expect(screen.getByText('contact.noContacts')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'common.close' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
