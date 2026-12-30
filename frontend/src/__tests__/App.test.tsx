// src/__tests__/App.test.tsx
// S-05: Code-Splitting - App rendert Login (eager) und laedt alle lazy
// Routen ueber Suspense (PageLoader -> Komponente). Die API wird komplett
// gemockt, damit keine Netzwerkaufrufe stattfinden.

import React from 'react';
import { render, screen, waitFor, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import App from '../App';
import i18n from 'utils/i18n/i18n';
import { validateToken } from '../shared/api/queries';
import { ReactQueryDevtools } from '@tanstack/react-query-devtools';

jest.mock('@tanstack/react-query-devtools', () => ({
  ReactQueryDevtools: jest.fn(() => null),
}));

// Alle API-Wrapper mocken (App + Login + Consent + lazy Routen greifen darauf zu)
jest.mock('../shared/api/queries', () => ({
  __esModule: true,
  API_URL: 'http://localhost:8888',
  login: jest.fn().mockResolvedValue(null),
  logout: jest.fn().mockResolvedValue(undefined),
  getUserProfile: jest.fn().mockResolvedValue({
    loginid: 1,
    loginname: 'demo',
    name: 'Demo',
    email: 'demo@example.org',
    anrede: 1,
    city: '',
    street: '',
    houseNumber: '',
    postalCode: '',
  }),
  getProfilePhoto: jest.fn().mockResolvedValue(null),
  updateUserData: jest.fn().mockResolvedValue({}),
  requestPasswordReset: jest.fn().mockResolvedValue({ success: true }),
  resetPassword: jest.fn().mockResolvedValue({ success: true }),
  validateToken: jest.fn().mockResolvedValue({ success: true }),
  updateAccessData: jest.fn().mockResolvedValue({ success: true }),
  getUserAnredeAndName: jest.fn().mockResolvedValue({ name: 'Demo', anredeText: '' }),
  getStates: jest.fn().mockResolvedValue([]),
  getAnrede: jest.fn().mockResolvedValue([]),
  getResumesWithUsers: jest.fn().mockResolvedValue([]),
  getResumeById: jest.fn().mockResolvedValue(null),
  updateOrCreateResume: jest.fn().mockResolvedValue({}),
  getHistoryByResumeId: jest.fn().mockResolvedValue([]),
  changeResumeStatus: jest.fn().mockResolvedValue({ success: true }),
  createOrUpdateContact: jest.fn().mockResolvedValue({}),
  getCompanies: jest.fn().mockResolvedValue([]),
  getContacts: jest.fn().mockResolvedValue([]),
  getMeConsent: jest.fn().mockResolvedValue({ auth: false }),
  saveMeConsent: jest.fn().mockResolvedValue(null),
  withdrawMeConsent: jest.fn().mockResolvedValue(null),
}));

const mockValidateToken = validateToken as jest.Mock;

const renderApp = () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });

  return render(
    <QueryClientProvider client={client}>
      <App />
    </QueryClientProvider>
  );
};

it('starts query devtools closed so they do not obscure the application', () => {
  window.history.pushState({}, '', '/');
  const { unmount } = renderApp();

  expect(ReactQueryDevtools).toHaveBeenCalledWith(
    expect.objectContaining({ initialIsOpen: false }),
    expect.anything()
  );
  unmount();
  window.history.pushState({}, '', '/');
});

/** Route wechseln, wie es ein Klick/Link tut (BrowserRouter lauscht auf popstate). */
const goto = async (path: string) => {
  await act(async () => {
    window.history.pushState({}, '', path);
    window.dispatchEvent(new PopStateEvent('popstate'));
  });
};

/** Prueft, dass die (ggf. lazy geladene) Seite ihre Ueberschrift rendert. */
const expectHeading = async (expected: string) => {
  await waitFor(() => {
    const headings = screen.queryAllByRole('heading', { level: 2 });

    expect(headings.some((h) => (h.textContent ?? '').trim().startsWith(expected.trim()))).toBe(
      true
    );
  });
};

describe('App (S-05 Code-Splitting)', () => {
  beforeAll(async () => {
    await i18n.changeLanguage('de');
  });

  it('rendert den Login-Bereich auf / (eager, kein Suspense noetig)', async () => {
    renderApp();

    await expectHeading(i18n.t('login.title'));
    expect(screen.getByLabelText(i18n.t('login.username'))).toBeInTheDocument();
  });

  it('laedt alle lazy Routen ueber Suspense', async () => {
    // Start outside Login so its session probe cannot redirect during route navigation.
    window.history.pushState({}, '', '/privacy');
    renderApp();

    // Profil (lazy)
    await goto('/profile');
    await expectHeading(`${i18n.t('profile.title')} ${i18n.t('common.edit')}`);
    expect(await screen.findByDisplayValue('Demo')).toBeInTheDocument();

    // Resumeliste (lazy)
    await goto('/resumes');
    await expectHeading(i18n.t('resumeList.title'));

    // Resume-Edit (lazy, neue Bewerbung)
    await goto('/resume/0');
    await expectHeading(i18n.t('resumeEdit.createTitle'));

    // Zugangsdaten (lazy)
    await goto('/changeaccess');
    await expectHeading(i18n.t('resumeList.changeAccess'));

    // Passwort anfordern (lazy)
    await goto('/restore');
    await expectHeading(i18n.t('passwordReset.requestTitle'));

    // Passwort zuruecksetzen (lazy) - Token wird gegen die API geprueft
    mockValidateToken.mockClear();
    await goto('/reset-password?token=abc');
    await expectHeading(i18n.t('resumeList.changeAccess'));
    await waitFor(() => expect(mockValidateToken).toHaveBeenCalledWith('abc'));

    // Rechtsseiten (lazy)
    await goto('/privacy');
    await expectHeading(i18n.t('common.privacy'));

    await goto('/impressum');
    await expectHeading(i18n.t('common.impressum'));
    expect(
      await screen.findByRole('heading', { level: 1, name: i18n.t('impressum.title') })
    ).toBeInTheDocument();
  }, 30000);
});
