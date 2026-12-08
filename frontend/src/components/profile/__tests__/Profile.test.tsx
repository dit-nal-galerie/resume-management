// src/components/profile/__tests__/Profile.test.tsx
// S-05: Profile nutzt den Wörterbuch-Cache useAnrede() statt eines direkten
// getAnrede()-Aufrufs - hier wird genau diese Datenfluss in die Select-Optionen geprüft.

import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';

import Profile from '../Profile';
import i18n from 'utils/i18n/i18n';
import { getAnrede, getUserProfile } from '../../../shared/api/queries';

jest.mock('../../../shared/api/queries', () => ({
  __esModule: true,
  getUserProfile: jest.fn(),
  updateUserData: jest.fn().mockResolvedValue({}),
  getAnrede: jest.fn(),
  getStates: jest.fn().mockResolvedValue([]),
  getUserAnredeAndName: jest.fn().mockResolvedValue({ name: '', anredeText: '' }),
  logout: jest.fn().mockResolvedValue(undefined),
}));

const mockGetUserProfile = getUserProfile as jest.Mock;
const mockGetAnrede = getAnrede as jest.Mock;

const renderProfile = () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });

  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/profile']}>
        <Profile />
      </MemoryRouter>
    </QueryClientProvider>
  );
};

describe('Profile (S-05 Dictionary-Cache)', () => {
  beforeAll(async () => {
    await i18n.changeLanguage('de');
  });

  beforeEach(() => {
    mockGetUserProfile.mockResolvedValue({
      loginid: 1,
      loginname: 'demo',
      name: 'Demo',
      email: 'demo@example.org',
      anrede: 1,
      city: 'Köln',
      street: 'Str.',
      houseNumber: '1',
      postalCode: '50000',
    });
    mockGetAnrede.mockResolvedValue([
      { id: 1, text: 'db.salutation.mr' },
      { id: 2, text: 'db.salutation.mrs' },
    ]);
  });

  it('rendert das Profil und füllt die Anrede-Optionen aus dem Cache', async () => {
    renderProfile();

    // Profil vom Server
    expect(await screen.findByDisplayValue('demo')).toBeInTheDocument();

    // Anrede-Select: neutraler Leerzustand + 2 gecachte Optionen (useAnrede)
    const select = screen.getByLabelText(i18n.t('contact.anrede')) as HTMLSelectElement;

    await waitFor(() => expect(select.options.length).toBe(3));
    expect(select.options[1].value).toBe('1');

    expect(mockGetUserProfile).toHaveBeenCalledTimes(1);
    expect(mockGetAnrede).toHaveBeenCalledTimes(1);
  });

  it('rendert auch dann, wenn das Anrede-Wörterbuch leer bleibt', async () => {
    mockGetAnrede.mockResolvedValue([]);

    renderProfile();

    expect(await screen.findByDisplayValue('demo')).toBeInTheDocument();
    const select = screen.getByLabelText(i18n.t('contact.anrede')) as HTMLSelectElement;

    // nur der disabled/hidden Leerzustand
    await waitFor(() => expect(select.options.length).toBe(1));
  });
});
