import React, { useState, useRef, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

import { useTranslation } from 'react-i18next';

import { FormField } from '../ui/FormField';
import '../../utils/i18n/i18n';
import { getUserAnredeAndName, login } from '../../shared/api/queries';
import { ApiError } from '../../shared/api/apiRequest';
import { useConsent } from '../../shared/consent/ConsentContext';
import { User } from '../../../../interfaces';
import Button from '../ui/Button';
import { useQueryClient } from '@tanstack/react-query';
import { beginSessionChange, SessionCoordinationError } from '../../shared/auth/sessionChanges';

const Login: React.FC = () => {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [loginname, setLoginname] = useState('');
  const [password, setPassword] = useState('');
  const [serverError, setServerError] = useState<string | null>(null);
  const [errors, setErrors] = useState<{ loginname?: string; password?: string }>({});
  const navigate = useNavigate();
  const location = useLocation();
  const loginInputRef = useRef<HTMLInputElement>(null);
  const { syncWithServer } = useConsent();

  useEffect(() => {
    // A failed protected request is authoritative even if a stale probe succeeds.
    if (location.state?.sessionLost) return;
    let active = true;

    getUserAnredeAndName()
      .then(() => {
        if (active) navigate('/resumes');
      })
      .catch(() => {
        if (active) setServerError(null);
      });

    return () => {
      active = false;
    };
  }, [location.state?.sessionLost, navigate]);

  const goToResume = () => {
    setServerError(null);
    navigate('/resumes');
  };
  const handleRegister = () => {
    localStorage.removeItem('user');
    navigate('/profile?isNew=true');
  };

  const handleRestorePassword = () => {
    navigate('/restore');
  };

  const handleLogin = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!loginname || !password) {
      setErrors({
        loginname: !loginname ? t('login.usernameRequired') : undefined,
        password: !password ? t('login.passwordRequired') : undefined,
      });

      return;
    }

    let endSessionChange: (() => void) | undefined;

    try {
      endSessionChange = await beginSessionChange();
      queryClient.clear();
      const userData: User | null = await login({ loginname, password });

      if (userData) {
        // S-03: localStorage <-> Server abgleichen, sobald jemand angemeldet ist.
        void syncWithServer();
        goToResume();
      } else {
        setServerError(t('login.invalidCredentials'));
        setErrors({
          loginname: t('login.checkUsername'),
          password: t('login.checkPassword'),
        });
        // loginInputRef.current?.focus();
      }
    } catch (error) {
      // S-06: Fehler als i18n-Key (ApiError), kein Rohtext.
      const messageKey =
        error instanceof SessionCoordinationError
          ? 'login.coordinationFailed'
          : error instanceof ApiError
            ? error.messageKey
            : 'api.error.server';

      setServerError(t(messageKey));

      if (error instanceof ApiError && error.status === 401) {
        // Falsche Zugangsdaten: zusätzlich die Felder markieren.
        setErrors({
          loginname: t('login.checkUsername'),
          password: t('login.checkPassword'),
        });
      }
      // loginInputRef.current?.focus();
    } finally {
      endSessionChange?.();
    }
  };

  const handleBlur = () => {
    setErrors({});
  };

  return (
    <div className="flex flex-1 items-center justify-center p-3 sm:p-6">
      <div className="w-full max-w-md rounded-lg bg-white p-4 shadow-md sm:p-6">
        {location.state?.sessionLost === true && (
          <p role="alert" className="mb-4 rounded-md bg-amber-50 p-3 text-sm text-amber-900">
            {t(location.state?.logoutFailed ? 'login.logoutFailed' : 'login.sessionExpired')}
          </p>
        )}
        <form onSubmit={handleLogin} className="space-y-4">
          {/* Username */}
          <FormField label={t('login.username')} htmlFor="loginname" error={errors.loginname}>
            <input
              id="loginname"
              type="text"
              className={`w-full rounded-md border p-2 focus:outline-none focus:ring-2 ${
                errors.loginname
                  ? 'border-danger-500 focus:ring-danger-500'
                  : 'focus:ring-primary-500 border-gray-300'
              }`}
              placeholder={t('login.usernamePlaceholder')}
              value={loginname}
              onChange={(e) => setLoginname(e.target.value)}
              onBlur={handleBlur}
              ref={loginInputRef}
            />
          </FormField>

          {/* Password */}
          <FormField label={t('login.password')} htmlFor="password" error={errors.password}>
            <input
              id="password"
              type="password"
              className={`w-full rounded-md border p-2 focus:outline-none focus:ring-2 ${
                errors.password
                  ? 'border-danger-500 focus:ring-danger-500'
                  : 'focus:ring-primary-500 border-gray-300'
              }`}
              placeholder={t('login.passwordPlaceholder')}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              onBlur={handleBlur}
            />
          </FormField>

          {/* Server error */}
          {serverError && <p className="text-danger-600 mt-2 text-center">{serverError}</p>}

          {/* Buttons */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            <Button type="submit" variant="primary">
              {t('login.loginButton')}
            </Button>
            <Button type="button" variant="secondary" onClick={handleRegister}>
              {t('login.registerButton')}
            </Button>
          </div>

          <div className="mt-4 text-center">
            <Button variant="ghost" onClick={handleRestorePassword}>
              {t('login.forgotPassword')}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default Login;
