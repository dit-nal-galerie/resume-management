import { useEffect, useLayoutEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { matchPath, useLocation, useNavigate } from 'react-router-dom';
import { ApiError, SESSION_UNAUTHORIZED_EVENT, type UnauthorizedRoute } from '../api/apiRequest';
import { getUserProfile } from '../api/queries';
import { sessionIdentityKey } from './sessionIdentity';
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
      queryClient.clear();
      setCheck({ route: '', status: 'loading' });
      setAttempt((value) => value + 1);
    };
    const unsubscribe = subscribeSessionChanges(invalidate);
    const onFocus = () => {
      if (protectedRoute) {
        recheckSession();
        void recoverAbandonedSessionChanges();
      }
    };

    window.addEventListener('focus', onFocus);

    return () => {
      unsubscribe();
      window.removeEventListener('focus', onFocus);
    };
  }, [protectedRoute, queryClient]);

  useLayoutEffect(() => {
    const onUnauthorized = (event: Event) => {
      const request = (event as CustomEvent<UnauthorizedRoute>).detail;

      if (
        protectedRoute &&
        request.route === route &&
        request.historyKey === window.history.state?.key
      ) {
        queryClient.clear();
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

        if (!Number.isSafeInteger(identity) || identity <= 0) {
          queryClient.clear();
          setCheck({ route: checkKey, status: 'error', error: 'api.error.server' });

          return;
        }
        const previous = queryClient.getQueryData<number>(sessionIdentityKey);

        if (previous !== undefined && previous !== identity) queryClient.clear();
        queryClient.setQueryData(sessionIdentityKey, identity);
        setCheck({ route: checkKey, status: 'allowed' });
      })
      .catch((error: unknown) => {
        if (!active || generation !== sessionGeneration()) return;
        if (error instanceof ApiError && error.status === 401) {
          queryClient.clear();
          navigate('/login', { replace: true, state: { sessionLost: true } });

          return;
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
    retry: () => {
      if (emergency) window.location.reload();
      else setAttempt((value) => value + 1);
    },
  };
}
