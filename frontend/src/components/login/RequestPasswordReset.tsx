import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { useTranslation } from 'react-i18next';
import { faAnglesLeft } from '@fortawesome/free-solid-svg-icons';
import { FormField } from '../ui/FormField';
import Button from '../ui/Button';
import ButtonIcon from '../ui/ButtonIcon';
import { requestPasswordReset } from '../../shared/api/queries';
import { isEmailLike } from '../../utils/validation';

const RequestPasswordReset: React.FC = () => {
  const { t } = useTranslation();
  const [loginname, setLoginname] = useState('');
  const [email, setEmail] = useState('');
  const [errors, setErrors] = useState<{ loginname?: string; email?: string }>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [isSuccess, setIsSuccess] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  const navigate = useNavigate();

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrors({});
    setServerError(null);

    let hasErrors = false;
    const newErrors: { loginname?: string; email?: string } = {};

    if (!loginname) {
      newErrors.loginname = t('passwordReset.usernameRequired');
      hasErrors = true;
    }
    if (!email) {
      newErrors.email = t('passwordReset.emailRequired');
      hasErrors = true;
    } else if (!isEmailLike(email)) {
      newErrors.email = t('passwordReset.invalidEmail');
      hasErrors = true;
    }
    if (hasErrors) {
      setErrors(newErrors);

      return;
    }

    try {
      setIsLoading(true);
      const result = await requestPasswordReset(email, loginname);

      if (result.success) {
        setIsSuccess(true);
      } else {
        setServerError(result.error || t('common.error'));
      }
    } catch (error) {
      setServerError(t('common.serverError'));
      console.error('Password reset request failed:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleBlur = () => {
    setErrors({});
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-100">
      <div className="w-full max-w-md rounded-lg bg-white p-6 shadow-md">
        <h2 className="mb-6 text-center text-2xl font-semibold">
          {t('passwordReset.requestTitle')}
        </h2>

        {isSuccess ? (
          <div className="text-center">
            <div className="border-success-400 bg-success-100 text-success-700 mb-4 rounded border px-4 py-3">
              <p>{t('passwordReset.emailSent')}</p>
              <p className="mt-2">{t('passwordReset.checkInbox')}</p>
            </div>
            <Button
              variant="primary"
              onClick={() => navigate('/login')}
              icon={<ButtonIcon icon={faAnglesLeft} />}
            >
              {t('navigation.backToLogin')}
            </Button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Server error */}
            {serverError && (
              <div className="border-danger-400 bg-danger-100 text-danger-700 mb-4 rounded border px-4 py-3">
                {serverError}
              </div>
            )}

            {/* Username */}
            <FormField label={t('passwordReset.username')} htmlFor="loginname">
              <input
                id="loginname"
                type="text"
                className={`w-full rounded-md border p-2 focus:outline-none focus:ring-2 ${
                  errors.loginname
                    ? 'border-danger-500 focus:ring-danger-500'
                    : 'focus:ring-primary-500 border-gray-300'
                }`}
                placeholder={t('passwordReset.usernamePlaceholder')}
                value={loginname}
                onChange={(e) => setLoginname(e.target.value)}
                onBlur={handleBlur}
                disabled={isLoading}
              />
              {errors.loginname && (
                <p className="text-danger-500 mt-1 text-sm">{errors.loginname}</p>
              )}
            </FormField>

            {/* Email */}
            <FormField label={t('passwordReset.email')} htmlFor="email">
              <input
                id="email"
                type="email"
                className={`w-full rounded-md border p-2 focus:outline-none focus:ring-2 ${
                  errors.email
                    ? 'border-danger-500 focus:ring-danger-500'
                    : 'focus:ring-primary-500 border-gray-300'
                }`}
                placeholder={t('passwordReset.emailPlaceholder')}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                onBlur={handleBlur}
                disabled={isLoading}
              />
              {errors.email && <p className="text-danger-500 mt-1 text-sm">{errors.email}</p>}
            </FormField>

            {/* Submit button */}
            <div className="mt-6 flex items-center justify-between">
              <Button type="submit" variant="primary" className="w-full" loading={isLoading}>
                {isLoading ? t('common.loading') : t('passwordReset.sendResetLink')}
              </Button>
            </div>

            {/* Back to login */}
            <div className="mt-4 text-center">
              <Button
                variant="ghost"
                onClick={() => navigate('/login')}
                disabled={isLoading}
                icon={<ButtonIcon icon={faAnglesLeft} />}
              >
                {t('navigation.backToLogin')}
              </Button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

export default RequestPasswordReset;
