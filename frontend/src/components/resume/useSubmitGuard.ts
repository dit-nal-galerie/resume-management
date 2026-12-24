import { useRef, useState } from 'react';

/** The ref closes the gap before React can render the disabled button. */
export function useSubmitGuard() {
  const active = useRef(false);
  const [pending, setPending] = useState(false);

  const begin = () => {
    if (active.current) return false;
    active.current = true;
    setPending(true);

    return true;
  };
  const finish = () => {
    active.current = false;
    setPending(false);
  };

  return { pending, begin, finish };
}
