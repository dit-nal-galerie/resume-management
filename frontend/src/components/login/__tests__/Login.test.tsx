// src/components/login/__tests__/Login.test.tsx
// S-06: Fehlerpfade des Logins – ApiError (Status + i18n-Key) statt Rohtext,
// 401 markiert zusätzlich die Felder, Erfolg synchronisiert den Consent.

import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import Login from '../Login';
import i18n from 'utils/i18n/i18n';
import { ApiError } from '../../../shared/api/apiRequest';
import { getUserAnredeAndName, login } from '../../../shared/api/queries';
import ProtectedSession from '../../../shared/auth/ProtectedSession';

jest.mock('../../../shared/api/queries', () => ({
  __esModule: true,
  login: jest.fn(),
  getUserAnredeAndName: jest.fn(),
  logout: jest.fn().mockResolvedValue(undefined),
}));

const mockSyncWithServer = jest.fn();

jest.mock('../../../shared/consent/ConsentContext', () => ({
  useConsent: () => ({ syncWithServer: mockSyncWithServer }),
}));

const mockLogin = login as jest.Mock;
const mockGetAnredeAndName = getUserAnredeAndName as jest.Mock;

const renderLogin = (sessionLost = false, logoutFailed = false, protectedShell = false) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter
        initialEntries={[
          { pathname: '/login', state: sessionLost ? { sessionLost, logoutFailed } : null },
        ]}
      >
        {protectedShell ? (
          <ProtectedSession>
            <Login />
          </ProtectedSession>
        ) : (
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/resumes" element={<p>resumes-seite</p>} />
            <Route path="/profile" element={<p>profil-seite</p>} />
            <Route path="/restore" element={<p>restore-seite</p>} />
          </Routes>
        )}
      </MemoryRouter>
    </QueryClientProvider>
  );

const submit = async (user: string, password: string) => {
  fireEvent.change(await screen.findByLabelText(/benutzername/i), {
    target: { value: user },
  });
  fireEvent.change(screen.getByLabelText(/^passwort$/i), { target: { value: password } });
  fireEvent.click(screen.getByRole('button', { name: /anmelden/i }));
};

describe('Login (S-06 Fehlermodell)', () => {
  beforeAll(async () => {
    await i18n.changeLanguage('de');
  });

  beforeEach(() => {
    jest.clearAllMocks();
    // Nicht eingeloggt: /meanrede schlägt fehl -> wir bleiben auf der Login-Seite.
    mockGetAnredeAndName.mockRejectedValue(new ApiError(401, 'backend.error.auth.unauthorized'));
  });

  it('zentriert das Formular im verfügbaren Inhaltsbereich statt in einer eigenen Viewport-Höhe', async () => {
    const { container } = renderLogin();
    const wrapper = container.firstElementChild;

    expect(await screen.findByLabelText(/benutzername/i)).toBeInTheDocument();
    expect(wrapper).toHaveClass('flex-1', 'items-center', 'justify-center');
    expect(container.querySelector('.min-h-screen')).not.toBeInTheDocument();
  });

  it('zeigt den Hinweis nur nach Sitzungsverlust und überspringt den Login-Probeaufruf', async () => {
    mockGetAnredeAndName.mockResolvedValue({ name: 'Demo' });
    renderLogin(true);

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Ihre Sitzung ist abgelaufen. Bitte melden Sie sich erneut an.'
    );
    expect(mockGetAnredeAndName).not.toHaveBeenCalled();
    expect(screen.getByLabelText(/benutzername/i)).toBeInTheDocument();
  });

  it('zeigt beim regulären Login keinen Hinweis auf eine abgelaufene Sitzung', () => {
    renderLogin();
    expect(screen.queryByText(i18n.t('login.sessionExpired'))).not.toBeInTheDocument();
  });

  it('warns when sign-out could not be coordinated', () => {
    renderLogin(true, true);
    expect(screen.getByRole('alert')).toHaveTextContent(i18n.t('login.logoutFailed'));
    expect(mockGetAnredeAndName).not.toHaveBeenCalled();
  });

  it('übersetzt den Hinweis auch auf Englisch', async () => {
    await i18n.changeLanguage('en');
    renderLogin(true);
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Your session has expired. Please sign in again.'
    );
    await i18n.changeLanguage('de');
  });

  it('zeigt bei 401 den Server-Key "Falsches Passwort" und markiert die Felder', async () => {
    mockLogin.mockRejectedValue(new ApiError(401, 'backend.error.auth.wrongPassword'));

    renderLogin();
    await submit('demo', 'falsch');

    expect(await screen.findByText('Falsches Passwort')).toBeInTheDocument();
    expect(screen.getByText('Überprüfen Sie den Benutzernamen')).toBeInTheDocument();
    expect(screen.getByText('Überprüfen Sie das Passwort')).toBeInTheDocument();
    expect(mockLogin).toHaveBeenCalledWith({ loginname: 'demo', password: 'falsch' });
  });

  it('preserves login errors through session transition notifications in the app shell', async () => {
    mockLogin.mockRejectedValue(new ApiError(401, 'backend.error.auth.wrongPassword'));
    renderLogin(false, false, true);
    await submit('demo', 'falsch');

    expect(await screen.findByText('Falsches Passwort')).toBeInTheDocument();
    expect(screen.getByText('Überprüfen Sie den Benutzernamen')).toBeInTheDocument();
    expect(screen.getByLabelText(/benutzername/i)).toHaveValue('demo');
  });

  it('zeigt bei Netzwerkfehlern (Status 0) nur den Key, ohne Feldfehler', async () => {
    mockLogin.mockRejectedValue(new ApiError(0, 'api.error.network'));

    renderLogin();
    await submit('demo', 'x');

    expect(await screen.findByText(i18n.t('api.error.network'))).toBeInTheDocument();
    expect(screen.queryByText('Überprüfen Sie den Benutzernamen')).not.toBeInTheDocument();
  });

  it('does not send credentials if secure session coordination is unavailable', async () => {
    const crypto = Object.getOwnPropertyDescriptor(globalThis, 'crypto');

    Object.defineProperty(globalThis, 'crypto', { configurable: true, value: undefined });
    try {
      renderLogin();
      await submit('demo', 'password');
      expect(await screen.findByText(i18n.t('login.coordinationFailed'))).toBeInTheDocument();
      expect(mockLogin).not.toHaveBeenCalled();
    } finally {
      if (crypto) Object.defineProperty(globalThis, 'crypto', crypto);
    }
  });

  it('does not send credentials when both session transports are unavailable', async () => {
    const storage = jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('storage blocked');
    });

    try {
      expect(globalThis.crypto).toBeDefined();
      renderLogin();
      await submit('demo', 'password');
      expect(await screen.findByText(i18n.t('login.coordinationFailed'))).toBeInTheDocument();
      expect(mockLogin).not.toHaveBeenCalled();
    } finally {
      storage.mockRestore();
    }
  });

  it('meldet unbekannte Nutzer mit login.invalidCredentials und Feldfehlern', async () => {
    mockLogin.mockResolvedValue(null);

    renderLogin();
    await submit('unknown', 'x');

    expect(await screen.findByText('Ungültiger Login oder Passwort')).toBeInTheDocument();
    expect(screen.getByText('Überprüfen Sie den Benutzernamen')).toBeInTheDocument();
    expect(mockSyncWithServer).not.toHaveBeenCalled();
  });

  it('nach erfolgreichem Login wird der Consent synchronisiert und navigiert', async () => {
    mockLogin.mockResolvedValue({ loginname: 'demo' });

    renderLogin();
    await submit('demo', 'richtig');

    expect(await screen.findByText('resumes-seite')).toBeInTheDocument();
    expect(mockSyncWithServer).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('Falsches Passwort')).not.toBeInTheDocument();
  });

  it('leere Pflichtfelder blockieren den Submit (kein API-Aufruf)', async () => {
    renderLogin();

    fireEvent.click(screen.getByRole('button', { name: /anmelden/i }));

    expect(await screen.findByText('Bitte geben Sie Ihren Benutzernamen ein')).toBeInTheDocument();
    expect(screen.getByText('Bitte geben Sie Ihr Passwort ein')).toBeInTheDocument();
    expect(mockLogin).not.toHaveBeenCalled();
  });

  it('Naviert zu Registrierung und Passwort-Wiederherstellung', async () => {
    renderLogin();

    fireEvent.click(screen.getByRole('button', { name: 'Registrieren' }));
    expect(await screen.findByText('profil-seite')).toBeInTheDocument();
  });

  it('Naviert zur Passwort-Wiederherstellung', async () => {
    renderLogin();

    fireEvent.click(screen.getByRole('button', { name: 'Passwort vergessen?' }));
    expect(await screen.findByText('restore-seite')).toBeInTheDocument();
  });
});
