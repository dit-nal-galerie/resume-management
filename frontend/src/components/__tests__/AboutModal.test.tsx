// src/components/__tests__/AboutModal.test.tsx
import React from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AboutModal } from '../AboutModal';
import '@testing-library/jest-dom';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) => key, // Mock: gibt Schlüssel zurück
  }),
}));

const renderModal = (isOpen: boolean, onClose = jest.fn()) => {
  const result = render(
    <MemoryRouter>
      <AboutModal isOpen={isOpen} onClose={onClose} />
    </MemoryRouter>
  );

  return { ...result, onClose };
};

describe('AboutModal', () => {
  it('zeigt Titel wenn geöffnet', () => {
    const { unmount } = renderModal(true);

    expect(screen.getByText('about.title')).toBeInTheDocument();

    // Headless-UI-Transition beenden, sonst läuft sie nach dem Test weiter.
    act(() => unmount());
  });

  it('rendered nicht wenn geschlossen', () => {
    const { container } = renderModal(false);

    expect(container).toBeEmptyDOMElement();
  });

  it('enthält Links zu Datenschutz und Impressum (S-02)', () => {
    const { onClose, unmount } = renderModal(true);

    const privacy = screen.getByText('common.privacy').closest('a');
    const impressum = screen.getByText('common.impressum').closest('a');

    expect(privacy).toHaveAttribute('href', '/privacy');
    expect(impressum).toHaveAttribute('href', '/impressum');

    fireEvent.click(privacy as HTMLElement);
    expect(onClose).toHaveBeenCalled();

    act(() => unmount());
  });

  it('hält den Schließen-Button außerhalb des scrollbaren Inhalts', () => {
    const { onClose, unmount } = renderModal(true);
    const dialog = screen.getByRole('dialog', { name: 'about.title' });
    const body = within(dialog).getByRole('region', { name: 'about.title' });
    const header = within(dialog).getByTestId('modal-header');
    const close = within(dialog).getByRole('button', { name: 'common.close' });

    expect(body).toHaveClass('overflow-y-auto', 'min-h-0');
    expect(body).toHaveAttribute('tabindex', '0');
    expect(body).toHaveTextContent('about.intro');
    expect(header).toHaveTextContent('about.title');
    expect(body).not.toContainElement(within(header).getByText('about.title'));
    expect(body).not.toContainElement(close);
    expect(within(dialog).getByTestId('modal-actions')).toContainElement(close);

    fireEvent.click(close);
    expect(onClose).toHaveBeenCalledTimes(1);
    act(() => unmount());
  });

  it('schließt den Dialog mit Escape', () => {
    const { onClose, unmount } = renderModal(true);

    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
    act(() => unmount());
  });
});
