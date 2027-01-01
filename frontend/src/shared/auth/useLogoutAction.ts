import { useSyncExternalStore } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { logout } from '../api/queries';
import { beginSessionChange } from './sessionChanges';

const storageKey = 'resume-logout-failed';

type LogoutStatus = 'idle' | 'pending' | 'failed';
let status: LogoutStatus = 'idle';
let unpersistedFailure = false;
let hasFailure = false;
const listeners = new Set<() => void>();

try {
  if (sessionStorage.getItem(storageKey) === '1') {
    status = 'failed';
    hasFailure = true;
  }
} catch {
  // Keep the warning in memory when session storage is unavailable.
}

function setStatus(next: LogoutStatus) {
  status = next;
  if (next === 'failed') hasFailure = true;
  else if (next === 'idle') hasFailure = false;
  try {
    if (next === 'failed') sessionStorage.setItem(storageKey, '1');
    else if (next === 'idle') sessionStorage.removeItem(storageKey);
    if (next !== 'pending') unpersistedFailure = false;
  } catch {
    if (next === 'failed') unpersistedFailure = true;
  }
  listeners.forEach((listener) => listener());
}

window.addEventListener('pageshow', () => {
  if (status === 'pending') return;
  try {
    if (sessionStorage.getItem(storageKey) === '1') setStatus('failed');
    else if (status === 'failed' && !unpersistedFailure) setStatus('idle');
  } catch {
    // Keep an existing warning if session storage cannot be read.
  }
});

function subscribe(listener: () => void) {
  listeners.add(listener);

  return () => listeners.delete(listener);
}

export function useLogoutAction() {
  const current = useSyncExternalStore(subscribe, () => status);
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const performLogout = async () => {
    if (status === 'pending') return;
    setStatus('pending');
    queryClient.clear();
    let finish: ((outcome?: 'logout') => void) | undefined;
    let succeeded = false;

    try {
      finish = await beginSessionChange();
      await logout();
      succeeded = true;
    } catch (error) {
      console.warn('Logout failed:', error);
      queryClient.clear();
      setStatus('failed');

      return;
    } finally {
      finish?.(succeeded ? 'logout' : undefined);
    }
    setStatus('idle');
    navigate('/login', { replace: true, state: { sessionLost: true } });
  };

  return { status: current, hasFailure, performLogout };
}
