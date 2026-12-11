// src/components/login/__tests__/RequestPasswordReset.test.tsx
// H-25 (Sonar ts:S8786): Die E-Mail-Validierung laeuft ueber isEmailLike()
// statt ueber die Regex /\S+@\S+\.\S+/ (super-lineares Backtracking).
// Das sichtbare Validierungsverhalten bleibt identisch.
//
// Hinweis: Das E-Mail-Feld hat type="email" - ein Klick auf Senden wird vom
// Browser (und jsdom) bei ungueltiger E-Mail ueber die interaktive
// Constraint-Validation abgefangen. Deshalb wird das Formular hier direkt
// ueber das submit-Event angestossen, um die eigene Validierung des
// Components zu pruefen.

import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

import RequestPasswordReset from '../RequestPasswordReset';
import i18n from 'utils/i18n/i18n';
import { requestPasswordReset } from '../../../shared/api/queries';

jest.mock('../../../shared/api/queries', () => ({
  __esModule: true,
  requestPasswordReset: jest.fn(),
}));

const mockRequestPasswordReset = requestPasswordReset as jest.Mock;

const renderForm = () => {
  const view = render(
    <MemoryRouter initialEntries={['/restore']}>
      <Routes>
        <Route path="/restore" element={<RequestPasswordReset />} />
        <Route path="/login" element={<h1>Anmeldung</h1>} />
      </Routes>
    </MemoryRouter>
  );
  const form = view.container.querySelector('form');

  expect(form).not.toBeNull();

  return { ...view, form: form as HTMLFormElement };
};

const submit = (form: HTMLFormElement) => fireEvent.submit(form);

describe('RequestPasswordReset (H-25, ts:S8786)', () => {
  beforeAll(async () => {
    await i18n.changeLanguage('de');
  });

  beforeEach(() => {
    jest.clearAllMocks();
    mockRequestPasswordReset.mockResolvedValue({ success: true });
  });

  it('zeigt bei ungültiger E-Mail den i18n-Fehler und sendet nichts', async () => {
    const { form } = renderForm();

    fireEvent.change(screen.getByLabelText(/e-?mail/i), { target: { value: 'keine-adresse' } });
    submit(form);

    expect(await screen.findByText(i18n.t('passwordReset.invalidEmail'))).toBeInTheDocument();
    expect(mockRequestPasswordReset).not.toHaveBeenCalled();
  });

  it('zeigt den Pflichtfeld-Loginnamen weiterhin an', async () => {
    const { form } = renderForm();

    submit(form);

    expect(await screen.findByText(i18n.t('passwordReset.usernameRequired'))).toBeInTheDocument();
    expect(mockRequestPasswordReset).not.toHaveBeenCalled();
  });

  it('prueft auch sehr lange Eingaben sofort (kein Backtracking-Haengen) und sendet', async () => {
    const { form } = renderForm();

    const longEmail = 'a@' + 'x'.repeat(5000) + '.' + 'y'.repeat(5000);
    const started = Date.now();

    fireEvent.change(screen.getByLabelText(/benutzername/i), { target: { value: 'demo' } });
    fireEvent.change(screen.getByLabelText(/e-?mail/i), { target: { value: longEmail } });
    submit(form);

    expect(Date.now() - started).toBeLessThan(2000);
    await waitFor(() => expect(mockRequestPasswordReset).toHaveBeenCalledWith(longEmail, 'demo'));
    expect(screen.queryByText(i18n.t('passwordReset.invalidEmail'))).not.toBeInTheDocument();
  });

  it('kehrt vom Formular per Tastatur zur Anmeldung zurück, ohne die Anfrage abzusenden', async () => {
    const user = userEvent.setup();

    renderForm();
    const back = screen.getByRole('button', { name: 'Zurück zur Anmeldeseite' });

    expect(back.querySelector('svg[data-icon="angles-left"]')).toHaveAttribute(
      'aria-hidden',
      'true'
    );
    back.focus();
    await user.keyboard('{Enter}');

    expect(screen.getByRole('heading', { name: 'Anmeldung' })).toBeInTheDocument();
    expect(mockRequestPasswordReset).not.toHaveBeenCalled();
  });

  it('kehrt nach der Bestätigung per Tastatur zur Anmeldung zurück', async () => {
    const user = userEvent.setup();
    const { form } = renderForm();

    await user.type(screen.getByLabelText(/benutzername/i), 'demo');
    await user.type(screen.getByLabelText(/e-?mail/i), 'demo@example.com');
    submit(form);
    expect(await screen.findByText(i18n.t('passwordReset.emailSent'))).toBeInTheDocument();
    const back = screen.getByRole('button', { name: 'Zurück zur Anmeldeseite' });

    expect(back.querySelector('svg[data-icon="angles-left"]')).toHaveAttribute(
      'aria-hidden',
      'true'
    );
    back.focus();
    await user.keyboard(' ');

    expect(screen.getByRole('heading', { name: 'Anmeldung' })).toBeInTheDocument();
    expect(mockRequestPasswordReset).toHaveBeenCalledTimes(1);
  });
});
