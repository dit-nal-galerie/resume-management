import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import Modal from '../Modal';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

describe('Modal', () => {
  it('keeps the header and actions outside the scrollable body and closes with Escape', () => {
    const onClose = jest.fn();

    render(
      <Modal isOpen onClose={onClose} title="Long dialog" footer={<button>Save</button>}>
        <p>Long content</p>
      </Modal>
    );

    const dialog = screen.getByRole('dialog', { name: 'Long dialog' });
    const body = within(dialog).getByTestId('modal-body');
    const header = within(dialog).getByTestId('modal-header');
    const actions = within(dialog).getByTestId('modal-actions');

    expect(body).toHaveClass('overflow-y-auto', 'min-h-0', 'flex-1');
    expect(body).toHaveAttribute('tabindex', '0');
    expect(body).toHaveAttribute('aria-label', 'Long dialog');
    expect(actions).toHaveClass('shrink-0');
    expect(header).toHaveClass('shrink-0');
    expect(header).toContainElement(within(dialog).getByText('Long dialog'));
    expect(body).not.toContainElement(header);
    expect(body).toHaveTextContent('Long content');
    expect(body).not.toContainElement(within(actions).getByRole('button', { name: 'Save' }));
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('uses the translated close action by default', () => {
    const onClose = jest.fn();

    render(
      <Modal isOpen onClose={onClose} title="Selection">
        Content
      </Modal>
    );
    fireEvent.click(screen.getByRole('button', { name: 'common.close' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
