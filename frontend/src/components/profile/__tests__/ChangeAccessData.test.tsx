// src/components/profile/__tests__/ChangeAccessData.test.tsx
// S-06: Die Fehlermeldung des Speicherpfads übersetzt den i18n-Key aus
// updateAccessData ({success,message}) – nie den Rohtext.

import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

import ChangeAccessData from '../ChangeAccessData';
import i18n from 'utils/i18n/i18n';
import { ApiError } from '../../../shared/api/apiRequest';
import { getUserProfile, updateAccessData } from '../../../shared/api/queries';

jest.mock('../../../shared/api/queries', () => ({
  __esModule: true,
  getUserProfile: jest.fn(),
  updateAccessData: jest.fn(),
  getUserAnredeAndName: jest.fn().mockResolvedValue({ name: 'Demo', anredeText: '' }),
  logout: jest.fn().mockResolvedValue(undefined),
}));

const mockGetUserProfile = getUserProfile as jest.Mock;
const mockUpdateAccessData = updateAccessData as jest.Mock;
let mockAlert: jest.SpyInstance;

const renderForm = () =>
  render(
    <MemoryRouter initialEntries={['/changeaccess']}>
      <Routes>
        <Route path="/changeaccess" element={<ChangeAccessData />} />
        <Route path="/resumes" element={<p>resumes-seite</p>} />
      </Routes>
    </MemoryRouter>
  );

const fillRequired = async () => {
  fireEvent.change(await screen.findByLabelText(/benutzername/i), {
    target: { value: 'demo' },
  });
  fireEvent.change(screen.getByLabelText(/e-mail/i), { target: { value: 'demo@example.org' } });
  // Alt-Passwort per id: das Checkbox-Label "Passwort Bearbeiten" matcht
  // den getByLabelText-Regex sonst ebenfalls.
  fireEvent.change(document.getElementById('oldPassword') as HTMLInputElement, {
    target: { value: 'alt' },
  });
};

const save = () => fireEvent.click(screen.getByRole('button', { name: i18n.t('common.save') }));

describe('ChangeAccessData (S-06)', () => {
  beforeAll(async () => {
    await i18n.changeLanguage('de');
  });

  beforeEach(() => {
    jest.clearAllMocks();
    mockAlert = jest.spyOn(window, 'alert').mockImplementation(() => undefined);
    mockGetUserProfile.mockResolvedValue({
      loginid: 1,
      loginname: 'demo',
      email: 'demo@example.org',
      name: 'Demo',
    });
  });

  afterEach(() => {
    mockAlert.mockRestore();
  });

  it('übersetzt den Fehler-Key der Serverantwort im Alert', async () => {
    mockUpdateAccessData.mockResolvedValue({
      success: false,
      message: 'backend.error.auth.oldPasswordWrong',
    });

    renderForm();
    await fillRequired();
    save();

    await waitFor(() =>
      expect(mockAlert).toHaveBeenCalledWith(
        'Fehler beim Speichern des Profils: Altes Passwort ist falsch'
      )
    );
    expect(mockUpdateAccessData).toHaveBeenCalledTimes(1);
  });

  it('speichert erfolgreich und navigiert zur Liste', async () => {
    mockUpdateAccessData.mockResolvedValue({
      success: true,
      user: { loginname: 'demo', email: 'neu@example.org' },
    });

    renderForm();
    await fillRequired();
    save();

    expect(await screen.findByText('resumes-seite')).toBeInTheDocument();
    expect(mockAlert).toHaveBeenCalledWith('Profil erfolgreich gespeichert');
    expect(localStorage.getItem('user')).toContain('neu@example.org');
  });

  it('zeigt bei werfendem Aufruf nur den globalen Speicher-Fehler', async () => {
    mockUpdateAccessData.mockRejectedValue(new ApiError(0, 'api.error.network'));

    renderForm();
    await fillRequired();
    save();

    await waitFor(() =>
      expect(mockAlert).toHaveBeenCalledWith('Fehler beim Speichern des Profils')
    );
    expect(mockAlert).not.toHaveBeenCalledWith(expect.stringContaining('Netzwerkfehler'));
  });

  it('blockt leere Pflichtfelder ohne Serveraufruf', async () => {
    renderForm();

    const loginname = await screen.findByLabelText(/benutzername/i);

    save();

    expect(await screen.findByText('Bitte geben Sie Ihren Benutzernamen ein')).toBeInTheDocument();
    expect(loginname).toHaveAttribute('aria-invalid', 'true');
    expect(loginname).toHaveClass('border-danger-600');
    expect(loginname).not.toHaveClass('border-gray-300');
    expect(mockUpdateAccessData).not.toHaveBeenCalled();
    expect(mockAlert).not.toHaveBeenCalled();

    fireEvent.change(loginname, { target: { value: 'demo' } });
    expect(loginname).toHaveAttribute('aria-invalid', 'false');
    expect(loginname).toHaveClass('border-gray-300');
    expect(loginname).not.toHaveClass('border-danger-600');
  });

  it('behandelt ein fehlgeschlagenes Profil-Logging als nicht eingeloggt', async () => {
    mockGetUserProfile.mockRejectedValue(new ApiError(401, 'backend.error.auth.unauthorized'));

    renderForm();

    // Komponente rendert weiter (storedUser bleibt null), Felder sind leer.
    expect(await screen.findByLabelText(/benutzername/i)).toHaveValue('');
  });
});
