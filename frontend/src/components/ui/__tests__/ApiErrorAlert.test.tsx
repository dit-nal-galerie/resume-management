// S-06: ApiErrorAlert zeigt einen API-Fehler an der Fundstelle (meldbar).
import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import i18n from 'utils/i18n/i18n';
import ApiErrorAlert from '../ApiErrorAlert';

describe('ApiErrorAlert', () => {
  it('rendert den übersetzten Key mit role="alert" (de)', async () => {
    await i18n.changeLanguage('de');

    render(<ApiErrorAlert messageKey="backend.error.auth.wrongPassword" />);

    const alert = screen.getByRole('alert');

    expect(alert).toHaveTextContent('Falsches Passwort');
  });

  it('übersetzt den Key auch in Englisch', async () => {
    await i18n.changeLanguage('en');

    render(<ApiErrorAlert messageKey="backend.error.auth.wrongPassword" />);

    expect(screen.getByRole('alert')).toHaveTextContent('Incorrect password.');
  });

  it('ruft onRetry beim Klick auf den Button auf', async () => {
    await i18n.changeLanguage('de');
    const onRetry = jest.fn();

    render(<ApiErrorAlert messageKey="api.error.server" onRetry={onRetry} />);

    const button = screen.getByRole('button', { name: 'Erneut versuchen' });

    fireEvent.click(button);

    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('ohne onRetry gibt es keinen Retry-Button', async () => {
    await i18n.changeLanguage('de');

    render(<ApiErrorAlert messageKey="api.error.network" />);

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Netzwerkfehler – keine Verbindung zum Server'
    );
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
