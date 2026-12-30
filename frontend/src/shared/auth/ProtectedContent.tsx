import React, { useLayoutEffect, useRef } from 'react';

/**
 * Portals escape the protected DOM subtree. During a focus check, suppress
 * siblings along its ancestor chain too, including newly mounted portals.
 */
export default function ProtectedContent({
  hidden,
  children,
}: React.PropsWithChildren<{ hidden: boolean }>) {
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const root = ref.current;

    if (!hidden || !root) return;

    const saved = new Map<HTMLElement, { inert: boolean; opacity: string; aria: string | null }>();
    const suppress = () => {
      let node: HTMLElement | null = root;

      while (node?.parentElement) {
        const parent: HTMLElement = node.parentElement;

        for (const sibling of Array.from(parent.children)) {
          if (
            !(sibling instanceof HTMLElement) ||
            sibling === node ||
            sibling.hasAttribute('data-session-loader')
          )
            continue;
          if (!saved.has(sibling)) {
            saved.set(sibling, {
              inert: sibling.inert,
              opacity: sibling.style.opacity,
              aria: sibling.getAttribute('aria-hidden'),
            });
          }
          sibling.inert = true;
          // Keep portal geometry intact: Headless UI closes dialogs when their
          // bounding box disappears. Opacity hides descendants even if they
          // override visibility, while inert blocks interaction.
          sibling.style.opacity = '0';
          sibling.setAttribute('aria-hidden', 'true');
        }
        if (parent === document.body) break;
        node = parent;
      }
    };

    suppress();
    const observer = new MutationObserver(suppress);

    observer.observe(document.body, { childList: true, subtree: true });

    return () => {
      observer.disconnect();
      saved.forEach((value, element) => {
        element.inert = value.inert;
        element.style.opacity = value.opacity;
        if (value.aria === null) element.removeAttribute('aria-hidden');
        else element.setAttribute('aria-hidden', value.aria);
      });
    };
  }, [hidden]);

  return (
    <div ref={ref} hidden={hidden}>
      {children}
    </div>
  );
}
