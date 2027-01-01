import React from 'react';
import { act, render } from '@testing-library/react';
import ProtectedContent from '../ProtectedContent';

describe('ProtectedContent', () => {
  it('masks new portals, ignores unrelated nested mutations, and restores original state', async () => {
    const portal = document.createElement('div');

    portal.style.opacity = '0.5';
    portal.setAttribute('aria-hidden', 'false');
    document.body.appendChild(portal);
    const { rerender, unmount } = render(<ProtectedContent hidden>Private</ProtectedContent>);

    expect(portal.style.opacity).toBe('0');
    const setAttribute = jest.spyOn(portal, 'setAttribute');

    await act(async () => {
      portal.appendChild(document.createElement('span'));
    });
    expect(setAttribute).not.toHaveBeenCalled();

    const newPortal = document.createElement('div');

    await act(async () => {
      document.body.appendChild(newPortal);
    });
    expect(newPortal.style.opacity).toBe('0');
    expect(newPortal.getAttribute('aria-hidden')).toBe('true');

    rerender(<ProtectedContent hidden={false}>Private</ProtectedContent>);
    expect(portal.style.opacity).toBe('0.5');
    expect(portal.getAttribute('aria-hidden')).toBe('false');
    expect(newPortal.style.opacity).toBe('');
    expect(newPortal.hasAttribute('aria-hidden')).toBe(false);
    setAttribute.mockRestore();
    unmount();
    portal.remove();
    newPortal.remove();
  });

  it('restores suppressed elements if observer setup throws', () => {
    const portal = document.createElement('div');

    portal.style.opacity = '0.4';
    document.body.appendChild(portal);
    const observe = jest.spyOn(MutationObserver.prototype, 'observe').mockImplementation(() => {
      throw new Error('observe failed');
    });
    const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});

    try {
      expect(() => render(<ProtectedContent hidden>Private</ProtectedContent>)).toThrow(
        'observe failed'
      );
      expect(portal.style.opacity).toBe('0.4');
      expect(portal.hasAttribute('aria-hidden')).toBe(false);
    } finally {
      observe.mockRestore();
      consoleError.mockRestore();
      portal.remove();
    }
  });
});
