import { useRef, useState } from 'react';
import { saveProfileKeywords } from '../../shared/api/queries';
import { ApiError } from '../../shared/api/apiRequest';

export function useProfileKeywords(
  initialKeywords: string,
  onBusyChange?: (busy: boolean) => void
) {
  const [keywords, setKeywords] = useState(() =>
    initialKeywords
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean)
  );
  const [busy, setBusy] = useState(false);
  const locked = useRef(false);
  const [message, setMessage] = useState('');
  const [isError, setIsError] = useState(false);
  const [inputError, setInputError] = useState(false);

  const clearError = () => {
    setMessage('');
    setIsError(false);
    setInputError(false);
  };

  const run = async (next: string[]) => {
    if (locked.current) return false;
    {
      const invalid = next.some(
        (word) =>
          Array.from(word).length > 100 || !/^[\p{L}\p{N}][\p{L}\p{N}\p{M}+#.-]*$/u.test(word)
      );
      const normalized = [...new Set(next.map((word) => word.toLowerCase()))];
      const error =
        next.length > 20
          ? 'profileKeywords.tooMany'
          : invalid
            ? 'profileKeywords.invalid'
            : Array.from(normalized.join(',')).length > 500
              ? 'profileKeywords.tooLong'
              : '';

      if (error) {
        setMessage(error);
        setIsError(true);
        setInputError(true);

        return false;
      }
    }
    locked.current = true;
    onBusyChange?.(true);
    setBusy(true);
    clearError();
    try {
      const result = await saveProfileKeywords(next);

      setKeywords(result);
      setMessage('profileKeywords.saved');

      return true;
    } catch (error) {
      setIsError(true);
      setMessage(
        error instanceof ApiError && error.status === 0
          ? 'api.error.network'
          : 'profileKeywords.saveError'
      );

      return false;
    } finally {
      locked.current = false;
      onBusyChange?.(false);
      setBusy(false);
    }
  };

  const move = (from: number, to: number) => {
    if (from === to || to < 0 || to >= keywords.length) return;
    const next = [...keywords];

    next.splice(to, 0, next.splice(from, 1)[0]);
    void run(next);
  };

  return { keywords, busy, message, isError, inputError, clearError, run, move };
}
