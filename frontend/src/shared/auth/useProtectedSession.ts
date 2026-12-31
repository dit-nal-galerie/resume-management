import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { matchPath, useLocation, useNavigate } from 'react-router-dom';
import { ApiError, SESSION_UNAUTHORIZED_EVENT, type UnauthorizedRoute } from '../api/apiRequest';
import { getUserProfile } from '../api/queries';
import { sessionIdentityKey, sessionSidKey, verifiedSessionGenerationKey } from './sessionIdentity';
import { clearFilePickerFocus, consumeFilePickerFocus } from './filePickerFocus';
import {
  emergencySessionPending,
  recheckSession,
  recoverAbandonedSessionChanges,
  sessionChangePending,
  sessionGeneration,
  subscribeSessionChanges,
} from './sessionChanges';

function isProtectedRoute(pathname: string, search: string): boolean {
  return (
    (Boolean(matchPath('/profile', pathname)) &&
      new URLSearchParams(search).get('isNew') !== 'true') ||
    Boolean(matchPath('/resumes', pathname)) ||
    Boolean(matchPath('/career', pathname)) ||
    Boolean(matchPath('/skills', pathname)) ||
    Boolean(matchPath('/resume/:resumeId', pathname)) ||
    Boolean(matchPath('/changeaccess', pathname))
  );
}

type Check = { route: string; status: 'loading' | 'allowed' | 'error'; error?: string };

export function useProtectedSession() {
  const { pathname, search, key } = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const route = pathname + search;
  const checkKey = `${route}:${key}`;
  const protectedRoute = isProtectedRoute(pathname, search);
  const [check, setCheck] = useState<Check>({ route: '', status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [mountKey, setMountKey] = useState(0);
  const focusEvent = useRef(false);
  const preserved = useRef<{ route: string; identity: number; sid: string } | null>(null);
  const pending = sessionChangePending();
  const emergency = emergencySessionPending();

  useEffect(() => {
    if (!protectedRoute || !pending || emergency) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void recoverAbandonedSessionChanges();
    }, 1000);

    return () => window.clearInterval(timer);
  }, [emergency, pending, protectedRoute]);

  useLayoutEffect(() => {
    const invalidate = () => {
      clearFilePickerFocus();
      const identity = queryClient.getQueryData<number>(sessionIdentityKey);
      const sid = queryClient.getQueryData<string>(sessionSidKey);

      if (
        focusEvent.current &&
        check.status === 'allowed' &&
        check.route === checkKey &&
        identity &&
        sid
      ) {
        preserved.current = { route: checkKey, identity, sid };
        setCheck({ route: checkKey, status: 'loading' });
      } else {
        preserved.current = null;
        queryClient.clear();
        setCheck({ route: '', status: 'loading' });
        if (protectedRoute) setMountKey((value) => value + 1);
      }
      setAttempt((value) => value + 1);
    };
    const unsubscribe = subscribeSessionChanges(invalidate);
    const onFocus = () => {
      if (protectedRoute) {
        // A recheck is already in progress or awaiting retry. Keep its hidden
        // draft until verification; real session-change events still invalidate it.
        if (preserved.current?.route === checkKey) return;
        if (!sessionChangePending() && consumeFilePickerFocus()) {
          void recoverAbandonedSessionChanges();

          return;
        }
        focusEvent.current = true;
        recheckSession();
        focusEvent.current = false;
        void recoverAbandonedSessionChanges();
      }
    };

    window.addEventListener('focus', onFocus);

    return () => {
      unsubscribe();
      window.removeEventListener('focus', onFocus);
    };
  }, [check.route, check.status, checkKey, protectedRoute, queryClient]);

  useLayoutEffect(() => {
    const onUnauthorized = (event: Event) => {
      const request = (event as CustomEvent<UnauthorizedRoute>).detail;

      if (
        protectedRoute &&
        request.route === route &&
        request.historyKey === window.history.state?.key
      ) {
        queryClient.clear();
        preserved.current = null;
        setMountKey((value) => value + 1);
        navigate('/login', { replace: true, state: { sessionLost: true } });
      }
    };

    window.addEventListener(SESSION_UNAUTHORIZED_EVENT, onUnauthorized);

    return () => window.removeEventListener(SESSION_UNAUTHORIZED_EVENT, onUnauthorized);
  }, [navigate, protectedRoute, queryClient, route]);

  useEffect(() => {
    if (!protectedRoute || sessionChangePending()) return;
    let active = true;
    const generation = sessionGeneration();

    setCheck({ route: checkKey, status: 'loading' });
    void getUserProfile()
      .then((profile) => {
        if (!active || generation !== sessionGeneration()) return;
        const identity = Number(profile.loginid);
        const rawSid = (profile as typeof profile & { sid?: unknown }).sid;
        const sid =
          typeof rawSid === 'string' && /^[A-Za-z0-9_-]{43}$/.test(rawSid) ? rawSid : undefined;

        if (!Number.isSafeInteger(identity) || identity <= 0) {
          queryClient.clear();
          preserved.current = null;
          setCheck({ route: checkKey, status: 'error', error: 'api.error.server' });

          return;
        }
        const previous = queryClient.getQueryData<number>(sessionIdentityKey);
        const retained = preserved.current;

        if (retained && (retained.identity !== identity || retained.sid !== sid)) {
          queryClient.clear();
          setMountKey((value) => value + 1);
        } else if (previous !== undefined && previous !== identity) queryClient.clear();
        preserved.current = null;
        queryClient.setQueryData(sessionIdentityKey, identity);
        if (sid) queryClient.setQueryData(sessionSidKey, sid);
        else queryClient.removeQueries({ queryKey: sessionSidKey, exact: true });
        queryClient.setQueryData(verifiedSessionGenerationKey, generation);
        setCheck({ route: checkKey, status: 'allowed' });
      })
      .catch((error: unknown) => {
        if (!active || generation !== sessionGeneration()) return;
        if (error instanceof ApiError && error.status === 401) {
          preserved.current = null;
          queryClient.clear();
          setMountKey((value) => value + 1);
          navigate('/login', { replace: true, state: { sessionLost: true } });

          return;
        }
        const temporary =
          !(error instanceof ApiError) ||
          error.status === 0 ||
          error.status >= 500 ||
          [408, 425, 429].includes(error.status);

        if (!temporary || !preserved.current) {
          preserved.current = null;
          queryClient.clear();
          setMountKey((value) => value + 1);
        }
        setCheck({
          route: checkKey,
          status: 'error',
          error: error instanceof ApiError ? error.messageKey : 'api.error.server',
        });
      });

    return () => {
      active = false;
    };
  }, [attempt, checkKey, navigate, protectedRoute, queryClient]);

  return {
    status: !protectedRoute
      ? 'allowed'
      : emergency
        ? 'error'
        : pending || check.route !== checkKey
          ? 'loading'
          : check.status,
    error: emergency ? 'api.error.sessionCoordination' : check.error,
    preserve:
      protectedRoute &&
      !pending &&
      !emergency &&
      check.route === checkKey &&
      check.status !== 'allowed' &&
      preserved.current?.route === checkKey,
    mountKey,
    retry: () => {
      if (emergency) window.location.reload();
      else setAttempt((value) => value + 1);
    },
  };
}
