import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { faAnglesLeft } from '@fortawesome/free-solid-svg-icons';
import { FormField } from '../ui/FormField';
import PageHeader from '../ui/PageHeader';
import Button from '../ui/Button';
import ButtonIcon from '../ui/ButtonIcon';
import { PageId } from '../ui/PageId';
import { validateToken, resetPassword } from '../../shared/api/queries';

const ResetPassword: React.FC = () => {
  const { t } = useTranslation();
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [token, setToken] = useState<string | null>(null);
  const [isTokenValid, setIsTokenValid] = useState(false);
  const [errors, setErrors] = useState<{ newPassword?: string; confirmPassword?: string }>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [isSuccess, setIsSuccess] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    const searchParams = new URLSearchParams(location.search);
    const tokenFromUrl = searchParams.get('token');

    if (!tokenFromUrl) {
      setServerError(t('passwordReset.invalidToken'));

      return;
    }

    setToken(tokenFromUrl);

    // Token gegen die API prüfen (Ablauf/Verwendung)
    let cancelled = false;

    validateToken(tokenFromUrl)
      .then((result) => {
        if (cancelled) return;
        if (result.success) {
          setIsTokenValid(true);
        } else {
          setServerError(t('passwordReset.invalidToken'));
        }
      })
      .catch(() => {
        if (cancelled) return;
        setServerError(t('passwordReset.invalidToken'));
      });

    return () => {
      cancelled = true;
    };
  }, [location, t]);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrors({});
    setServerError(null);

    let hasErrors = false;
    const newErrors: { newPassword?: string; confirmPassword?: string } = {};

    if (!newPassword || newPassword.length < 2) {
      newErrors.newPassword = t('passwordReset.passwordMinLength');
      hasErrors = true;
    }
    if (!confirmPassword) {
      newErrors.confirmPassword = t('passwordReset.confirmPasswordRequired');
      hasErrors = true;
    } else if (newPassword !== confirmPassword) {
      newErrors.confirmPassword = t('passwordReset.passwordsDoNotMatch');
      hasErrors = true;
    }
    if (hasErrors) {
      setErrors(newErrors);

      return;
    }
    if (!token || !isTokenValid) {
      setServerError(t('passwordReset.invalidToken'));

      return;
    }
    try {
      setIsLoading(true);
      const result = await resetPassword({ token, password: newPassword });

      if (result.success) {
        setIsSuccess(true);
        setTimeout(() => {
          navigate('/login');
        }, 3000);
      } else {
        setServerError(result.error ? t(result.error) : t('common.error'));
      }
    } catch (error) {
      setServerError(t('common.serverError'));
      console.error('Reset password error:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleBlur = () => {
    setErrors({});
  };

  return (
    <div className="mx-auto max-w-5xl rounded-lg bg-white p-6 shadow-md">
      <PageHeader pageTitle={t('resumeList.changeAccess')} pageId={PageId.Login} />
      <div className="flex min-h-screen items-center justify-center bg-gray-100">
        <div className="w-full max-w-md rounded-lg bg-white p-6 shadow-md">
          <h2 className="mb-6 text-center text-2xl font-semibold">
            {t('passwordReset.resetTitle')}
          </h2>

          {isSuccess ? (
            <div className="text-center">
              <div className="border-success-400 bg-success-100 text-success-700 mb-4 rounded border px-4 py-3">
                <p>{t('passwordReset.resetSuccess')}</p>
                <p className="mt-2">{t('passwordReset.redirecting')}</p>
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

              {/* New password */}
              <FormField label={t('passwordReset.newPassword')} htmlFor="newPassword">
                <input
                  id="newPassword"
                  type="password"
                  className={`w-full rounded-md border p-2 focus:outline-none focus:ring-2 ${
                    errors.newPassword
                      ? 'border-danger-500 focus:ring-danger-500'
                      : 'focus:ring-primary-500 border-gray-300'
                  }`}
                  placeholder={t('passwordReset.newPasswordPlaceholder')}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  onBlur={handleBlur}
                  disabled={isLoading}
                />
                {errors.newPassword && (
                  <p className="text-danger-500 mt-1 text-sm">{errors.newPassword}</p>
                )}
              </FormField>

              {/* Confirm password */}
              <FormField label={t('passwordReset.confirmPassword')} htmlFor="confirmPassword">
                <input
                  id="confirmPassword"
                  type="password"
                  className={`w-full rounded-md border p-2 focus:outline-none focus:ring-2 ${
                    errors.confirmPassword
                      ? 'border-danger-500 focus:ring-danger-500'
                      : 'focus:ring-primary-500 border-gray-300'
                  }`}
                  placeholder={t('passwordReset.confirmPasswordPlaceholder')}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  onBlur={handleBlur}
                  disabled={isLoading}
                />
                {errors.confirmPassword && (
                  <p className="text-danger-500 mt-1 text-sm">{errors.confirmPassword}</p>
                )}
              </FormField>

              {/* Submit button */}
              <div className="mt-6 flex items-center justify-between">
                <Button
                  type="submit"
                  variant="primary"
                  className="w-full"
                  loading={isLoading}
                  disabled={isLoading || !token || !isTokenValid}
                >
                  {isLoading ? t('common.loading') : t('passwordReset.resetPassword')}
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
    </div>
  );
};

export default ResetPassword;
