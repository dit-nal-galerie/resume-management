// src/components/contact/__tests__/ContactFormModal.test.tsx
// S-05: ContactFormModal nutzt useAnrede() (Wörterbuch-Cache) statt eines
// direkten getAnrede()-Aufrufs - inkl. Fehlerpfad (console.error-Log).

import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import ContactFormModal from '../ContactFormModal';
import i18n from 'utils/i18n/i18n';
import { Contact } from '../../../../../interfaces';
import { getAnrede } from '../../../shared/api/queries';

jest.mock('../../../shared/api/queries', () => ({
  __esModule: true,
  getAnrede: jest.fn(),
  getStates: jest.fn().mockResolvedValue([]),
}));

const mockGetAnrede = getAnrede as jest.Mock;

const contact: Contact = {
  contactid: 0,
  vorname: '',
  name: '',
  email: '',
  anrede: 0,
  company: 0,
  ref: 0,
};

const renderModal = () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });

  return render(
    <QueryClientProvider client={client}>
      <ContactFormModal isOpen={true} contact={contact} onSave={jest.fn()} onClose={jest.fn()} />
    </QueryClientProvider>
  );
};

describe('ContactFormModal (S-05 Dictionary-Cache)', () => {
  beforeAll(async () => {
    await i18n.changeLanguage('de');
  });

  it('rendert die Anrede-Optionen aus dem Wörterbuch-Cache', async () => {
    mockGetAnrede.mockResolvedValue([
      { id: 1, text: 'db.salutation.mr' },
      { id: 2, text: 'db.salutation.mrs' },
    ]);

    renderModal();

    const select = screen.getByLabelText(i18n.t('contact.anrede')) as HTMLSelectElement;

    await waitFor(() => expect(select.options.length).toBe(2));
    expect(select.options[0].value).toBe('1');
    expect(mockGetAnrede).toHaveBeenCalledTimes(1);
  });

  it('loggt einen Wörterbuch-Fehler und rendert weiter', async () => {
    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined);

    mockGetAnrede.mockRejectedValue(new Error('offline'));

    renderModal();

    await waitFor(() => expect(errorSpy).toHaveBeenCalled());
    // Modal bleibt benutzbar (Leerzustand)
    expect(screen.getByLabelText(i18n.t('contact.anrede'))).toBeInTheDocument();

    errorSpy.mockRestore();
  });
});
