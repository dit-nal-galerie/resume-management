// S-06: ErrorBoundary ist das Render-Fallback, wenn eine Route wirft.
import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import i18n from 'utils/i18n/i18n';
import ErrorBoundary from '../ErrorBoundary';

// React loggt abgefangene Render-Fehler via console.error – erwartet hier.
beforeAll(() => {
  jest.spyOn(console, 'error').mockImplementation(() => {});
});

afterAll(() => {
  (console.error as jest.Mock).mockRestore();
});

describe('ErrorBoundary', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('de');
  });

  it('zeigt das deutsche Fallback-UI, wenn ein Kind wirft', () => {
    const Bomb: React.FC = () => {
      throw new Error('render-boom');
    };

    render(
      <ErrorBoundary>
        <Bomb />
      </ErrorBoundary>
    );

    expect(screen.getByRole('alert')).toHaveTextContent('Etwas ist schiefgelaufen');
    expect(
      screen.getByText(
        'Diese Seite konnte nicht dargestellt werden. Bitte versuchen Sie es erneut.'
      )
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Erneut versuchen' })).toBeInTheDocument();
  });

  it('rendert die Kinder normal, solange nichts wirft', () => {
    render(
      <ErrorBoundary>
        <p>gesunder Inhalt</p>
      </ErrorBoundary>
    );

    expect(screen.getByText('gesunder Inhalt')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('setzt der Retry-Button zurück und rendert wieder', () => {
    let shouldThrow = true;
    const Flaky: React.FC = () => {
      if (shouldThrow) throw new Error('once');

      return <p>wieder da</p>;
    };

    render(
      <ErrorBoundary>
        <Flaky />
      </ErrorBoundary>
    );

    expect(screen.getByRole('alert')).toBeInTheDocument();

    shouldThrow = false;
    fireEvent.click(screen.getByRole('button', { name: 'Erneut versuchen' }));

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByText('wieder da')).toBeInTheDocument();
  });
});
