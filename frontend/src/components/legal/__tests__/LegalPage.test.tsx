// src/components/legal/__tests__/LegalPage.test.tsx
import React from 'react';
import { act, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import LegalPage from '../LegalPage';
import i18n from 'utils/i18n/i18n';

// PageHeader ruft das API auf – im Unit-Test nicht erwünscht.
// Der Promise bleibt absichtlich pending, damit kein State-Update nach dem Test erfolgt.
jest.mock('../../../shared/api/queries', () => ({
  getUserAnredeAndName: jest.fn(() => new Promise(() => undefined)),
  logout: jest.fn().mockResolvedValue(undefined),
}));

const renderPage = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/privacy" element={<LegalPage type="privacy" />} />
        <Route path="/impressum" element={<LegalPage type="impressum" />} />
      </Routes>
    </MemoryRouter>
  );

describe('LegalPage (S-02)', () => {
  beforeAll(async () => {
    await i18n.changeLanguage('de');
  });

  it('rendert die Datenschutzerklärung mit Verantwortlichen und Rechten', () => {
    renderPage('/privacy');

    const page = screen.getByTestId('legal-page');

    expect(page).toHaveAttribute('data-legal', 'privacy');
    expect(
      screen.getByRole('heading', { level: 1, name: 'Datenschutzerklärung' })
    ).toBeInTheDocument();
    expect(screen.getByText('Verantwortlicher')).toBeInTheDocument();
    expect(screen.getByText(/Musterstraße 1/)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Ihre Rechte' })).toBeInTheDocument();
    expect(screen.getByTestId('legal-placeholder-hint')).toBeInTheDocument();
  });

  it('rendert das Impressum mit Anbieterangaben', () => {
    renderPage('/impressum');

    const page = screen.getByTestId('legal-page');

    expect(page).toHaveAttribute('data-legal', 'impressum');
    expect(screen.getByRole('heading', { level: 1, name: 'Impressum' })).toBeInTheDocument();
    expect(screen.getByText('Anbieter')).toBeInTheDocument();
    expect(screen.getByText(/DE123456789/)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Urheberrecht' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Haftung für Links' })).toBeInTheDocument();
  });

  it('rendert die englische Übersetzung (en-Locale vollständig)', async () => {
    await i18n.changeLanguage('en');
    renderPage('/privacy');

    expect(screen.getByRole('heading', { level: 1, name: 'Privacy Policy' })).toBeInTheDocument();
    expect(screen.getByText('Controller')).toBeInTheDocument();
    expect(screen.getByText('Your rights')).toBeInTheDocument();

    // Sprache wieder zurücksetzen – im act, damit der LanguageSwitcher nicht postet.
    await act(async () => {
      await i18n.changeLanguage('de');
    });
  });
});
