// src/components/ui/__tests__/Button.test.tsx
// H-02: Design-System-Button - Varianten (Design-Tokens), Ladezustand,
// Icon-Slot (Kompatibilitaet zu ButtonIcon aus H-01) und Props-Durchreich.
import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { faFloppyDisk } from '@fortawesome/free-solid-svg-icons';

import Button from '../Button';
import ButtonIcon from '../ButtonIcon';

describe('Button (H-02)', () => {
  it('rendert primary als Default-Variante mit den Token-Klassen', () => {
    render(<Button>Speichern</Button>);

    const button = screen.getByRole('button', { name: 'Speichern' });

    expect(button).toHaveClass('bg-primary-600', 'text-white', 'hover:bg-primary-700');
    expect(button).toHaveClass('min-h-11', 'min-w-11');
    expect(button).not.toHaveAttribute('aria-busy');
  });

  it('secondary nutzt die neutrale graue Flaechen (border + bg-white)', () => {
    render(
      <Button variant="secondary" type="button">
        Abbrechen
      </Button>
    );

    const button = screen.getByRole('button', { name: 'Abbrechen' });

    expect(button).toHaveClass('border', 'border-gray-300', 'bg-white', 'text-gray-700');
    expect(button).not.toHaveClass('bg-primary-600');
    expect(button).toHaveAttribute('type', 'button');
  });

  it('danger nutzt die danger-Skala', () => {
    render(<Button variant="danger">Entfernen</Button>);

    const button = screen.getByRole('button', { name: 'Entfernen' });

    expect(button).toHaveClass('bg-danger-600', 'text-white', 'hover:bg-danger-700');
  });

  it('ghost ist transparent und hebt sich nur bei Hover ab', () => {
    render(<Button variant="ghost">Verlauf</Button>);

    const button = screen.getByRole('button', { name: 'Verlauf' });

    expect(button).toHaveClass('bg-transparent', 'text-gray-700', 'hover:bg-gray-100');
  });

  it('loading deaktiviert den Button, setzt aria-busy und zeigt einen Spinner', () => {
    render(
      <Button loading variant="primary">
        Speichern
      </Button>
    );

    const button = screen.getByRole('button', { name: 'Speichern' });

    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('aria-busy', 'true');
    // Spinner ist dekorativ (aria-hidden) - der Zustand steht in aria-busy
    expect(button.querySelector('svg[aria-hidden="true"]')).not.toBeNull();
  });

  it('ohne loading gibt es keinen Spinner und kein aria-busy', () => {
    render(<Button>Speichern</Button>);

    const button = screen.getByRole('button', { name: 'Speichern' });

    expect(button).not.toBeDisabled();
    expect(button).not.toHaveAttribute('aria-busy');
    expect(button.querySelector('svg')).toBeNull();
  });

  it('zeigt den icon-Slot vor dem Label und behaelt den Accessible-Name', () => {
    render(
      <Button variant="primary" icon={<span data-testid="slot-icon" />}>
        Neu
      </Button>
    );

    const button = screen.getByRole('button', { name: 'Neu' });

    expect(screen.getByTestId('slot-icon')).toBeInTheDocument();
    // Icon dekorativ: kein eigener Accessible-Name (ADR-4)
    expect(button.querySelector('[aria-hidden="true"]')).not.toBeNull();
    expect(button.textContent).toContain('Neu');
  });

  it('ist mit ButtonIcon (H-01) kompatibel - Icon im Slot, Label unveraendert', () => {
    render(
      <Button variant="primary" icon={<ButtonIcon icon={faFloppyDisk} />}>
        Speichern
      </Button>
    );

    const button = screen.getByRole('button', { name: 'Speichern' });

    expect(button.querySelector('.fa-floppy-disk')).not.toBeNull();
    expect(button.textContent).toContain('Speichern');
  });

  it('sendet ein Formular nur mit einem expliziten Submit-Button ab', () => {
    const onSubmit = jest.fn((event: React.FormEvent) => event.preventDefault());
    const onCancel = jest.fn();

    render(
      <form onSubmit={onSubmit}>
        <Button variant="secondary" onClick={onCancel}>
          Abbrechen
        </Button>
        <Button type="submit">Anmelden</Button>
      </form>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Abbrechen' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onSubmit).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Anmelden' }));
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('lässt einen Submit während des Ladens nicht erneut auslösen', () => {
    const onSubmit = jest.fn((event: React.FormEvent) => event.preventDefault());

    render(
      <form onSubmit={onSubmit}>
        <Button type="submit" loading>
          Speichern
        </Button>
      </form>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Speichern' }));
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('unterstützt den Fokus per Ref und ein explizites Label für reine Icons', () => {
    const ref = React.createRef<HTMLButtonElement>();

    render(<Button ref={ref} aria-label="Speichern" icon={<ButtonIcon icon={faFloppyDisk} />} />);

    ref.current?.focus();
    expect(screen.getByRole('button', { name: 'Speichern' })).toHaveFocus();
  });

  it('haengt className an die Varianten-Klassen an', () => {
    render(
      <Button variant="primary" className="w-full">
        Senden
      </Button>
    );

    const button = screen.getByRole('button', { name: 'Senden' });

    expect(button).toHaveClass('bg-primary-600', 'w-full');
  });

  it('setzt disabled unabhaengig vom Ladezustand', () => {
    render(
      <Button variant="secondary" disabled>
        Zurueck
      </Button>
    );

    expect(screen.getByRole('button', { name: 'Zurueck' })).toBeDisabled();
  });
});
