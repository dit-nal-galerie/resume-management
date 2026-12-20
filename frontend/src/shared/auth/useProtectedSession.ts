import { useEffect, useLayoutEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { matchPath, useLocation, useNavigate } from 'react-router-dom';
import { ApiError, SESSION_UNAUTHORIZED_EVENT, type UnauthorizedRoute } from '../api/apiRequest';
import { getUserProfile } from '../api/queries';

function isProtectedRoute(pathname: string, search: string): boolean {
  return (
    (Boolean(matchPath('/profile', pathname)) &&
      new URLSearchParams(search).get('isNew') !== 'true') ||
    Boolean(matchPath('/resumes', pathname)) ||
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
    if (!protectedRoute) return;
    let active = true;

    setCheck({ route: checkKey, status: 'loading' });
    void getUserProfile()
      .then(() => {
        if (active) setCheck({ route: checkKey, status: 'allowed' });
      })
      .catch((error: unknown) => {
        if (!active) return;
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
    status: !protectedRoute ? 'allowed' : check.route !== checkKey ? 'loading' : check.status,
    error: check.error,
    retry: () => setAttempt((value) => value + 1),
  };
}
