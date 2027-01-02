// src/components/profile/__tests__/Profile.test.tsx
// S-05: Profile nutzt den Wörterbuch-Cache useAnrede() statt eines direkten
// getAnrede()-Aufrufs - hier wird genau diese Datenfluss in die Select-Optionen geprüft.

import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';

import Profile from '../Profile';
import i18n from 'utils/i18n/i18n';
import {
  getAnrede,
  getUserProfile,
  updateUserData,
  uploadProfilePhoto,
} from '../../../shared/api/queries';

jest.mock('../../../shared/api/queries', () => ({
  __esModule: true,
  getUserProfile: jest.fn(),
  getProfilePhoto: jest.fn().mockResolvedValue(null),
  uploadProfilePhoto: jest.fn(),
  deleteProfilePhoto: jest.fn(),
  updateUserData: jest.fn().mockResolvedValue({}),
  getAnrede: jest.fn(),
  getTitles: jest.fn().mockResolvedValue([
    { id: 0, value: 'profile.title.none', position: 'prefix' },
    { id: 3, value: 'profile.title.doctor', position: 'prefix' },
  ]),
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
    jest.clearAllMocks();
    URL.createObjectURL = jest.fn(() => 'blob:photo');
    URL.revokeObjectURL = jest.fn();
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

  it('retains the staged photo after partial failure and retries only the photo', async () => {
    (uploadProfilePhoto as jest.Mock)
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(undefined);
    const { container } = renderProfile();

    await screen.findByDisplayValue('demo');
    const input = screen.getByLabelText('Profilfoto auswählen');

    await waitFor(() => expect(input).not.toBeDisabled());
    fireEvent.change(screen.getByLabelText(/passwort/i), { target: { value: 'password' } });
    const file = new File(['x'], 'photo.png', { type: 'image/png' });

    fireEvent.change(input, { target: { files: [file] } });
    expect(uploadProfilePhoto).not.toHaveBeenCalled();
    fireEvent.submit(container.querySelector('form') as HTMLFormElement);
    expect(await screen.findByRole('alert')).toHaveTextContent('Profil wurde gespeichert');
    expect(screen.getByText('photo.png')).toBeInTheDocument();
    fireEvent.submit(container.querySelector('form') as HTMLFormElement);
    await waitFor(() => expect(uploadProfilePhoto).toHaveBeenCalledTimes(2));
    expect(updateUserData).toHaveBeenCalledTimes(1);
  });

  it('loads the selected title and saves the changed numeric ID', async () => {
    mockGetUserProfile.mockResolvedValue({
      loginname: 'demo',
      name: 'Demo',
      email: 'demo@example.org',
      anrede: 1,
      title: 3,
    });
    const { container } = renderProfile();
    const select = await screen.findByLabelText('Titel');

    await waitFor(() => expect(select).toHaveValue('3'));
    fireEvent.change(select, { target: { value: '0' } });
    fireEvent.change(screen.getByLabelText(/passwort/i), { target: { value: 'password' } });
    fireEvent.submit(container.querySelector('form') as HTMLFormElement);
    await waitFor(() =>
      expect(updateUserData).toHaveBeenCalledWith(expect.objectContaining({ title: 0 }))
    );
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

  // H-25 (ts:S8786): E-Mail-Validierung laeuft ueber isEmailLike() - das
  // sichtbare Validierungsverhalten bleibt identisch zur alten Regex.
  // (type="email" blockiert das Klick-Submit, deshalb wird das submit-Event
  // direkt ausgeloest, um die Validierung des Components zu pruefen.)
  it('zeigt bei ungültiger E-Mail den Validierungsfehler und speichert nicht', async () => {
    const { container } = renderProfile();

    expect(await screen.findByDisplayValue('demo')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/e-?mail/i), { target: { value: 'keine-adresse' } });
    fireEvent.submit(container.querySelector('form') as HTMLFormElement);

    expect(await screen.findByText(i18n.t('validation.email'))).toBeInTheDocument();
    expect(updateUserData).not.toHaveBeenCalled();
  });

  // H-25 (ts:S9383): Das Profil-Laden ist kein floating Promise - bei einem
  // Ablehnungs-Fehler laeuft der Catch (Konsole) und die Seite bleibt stabil.
  it('bleibt stabil, wenn das Laden des Profils ablehnt', async () => {
    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined);

    mockGetUserProfile.mockClear();
    mockGetUserProfile.mockRejectedValue(new Error('network down'));

    renderProfile();

    await waitFor(() => expect(mockGetUserProfile).toHaveBeenCalledTimes(1));
    await waitFor(() =>
      expect(errorSpy).toHaveBeenCalledWith('Error loading profile:', expect.any(Error))
    );
    expect(await screen.findByRole('button', { name: i18n.t('common.save') })).toBeInTheDocument();

    errorSpy.mockRestore();
  });
});
