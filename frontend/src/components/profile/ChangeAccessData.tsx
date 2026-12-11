import React, { useEffect, useState } from 'react';

import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { FormField, getInputClasses } from '../ui/FormField';
import { getUserProfile, updateAccessData } from '../../shared/api/queries';
import PageHeader from '../ui/PageHeader';
import ButtonIcon from '../ui/ButtonIcon';
import Button from '../ui/Button';
import { PageId } from '../ui/PageId';
import { faAnglesLeft, faCheck } from '@fortawesome/free-solid-svg-icons';
import { User } from '../../../../interfaces';

const ChangeAccessData: React.FC = () => {
  const { t } = useTranslation();
  const [storedUser, setStoredUser] = useState<User | null>(null);

  const [formData, setFormData] = useState({
    loginname: '',
    email: '',
    password: '',
    password2: '',
    oldPassword: '',
    changePassword: false,
  });

  const [errors, setErrors] = useState<{ [key: string]: string }>({});

  useEffect(() => {
    getUserProfile()
      .then(setStoredUser)
      .catch(() => setStoredUser(null));
    if (storedUser) {
      setFormData({
        loginname: storedUser.loginname,
        email: storedUser.email,
        password: '',
        password2: '',
        oldPassword: '',
        changePassword: false,
      });
    }
  }, []);

  const handleFieldChange = (field: keyof typeof formData, value: string | boolean) => {
    setFormData((prev) => ({
      ...prev,
      [field]: value,
    }));
    setErrors((prev) => ({
      ...prev,
      [field]: '', // Fehler beim Tippen zurücksetzen
    }));
  };

  const navigate = useNavigate();
  const handleBack = () => {
    navigate('/resumes');
  };

  const requiredMark = <span className="text-danger-600">*</span>;

  const validate = () => {
    const newErrors: { [key: string]: string } = {};

    if (!formData.loginname) newErrors.loginname = t('login.usernameRequired');
    if (!formData.email) newErrors.email = t('profile.emailRequired');
    if (!formData.oldPassword) newErrors.oldPassword = t('login.passwordRequired');
    if (formData.changePassword) {
      if (!formData.password) newErrors.password = t('login.passwordRequired');
      if (!formData.password2) newErrors.password2 = t('passwordReset.confirmPasswordRequired');
      if (formData.password !== formData.password2)
        newErrors.password2 = t('passwordReset.passwordsDontMatch');
    }
    setErrors(newErrors);

    return Object.keys(newErrors).length === 0;
  };

  const handleSave = async () => {
    if (!validate()) return;
    try {
      const response = await updateAccessData({ ...formData });

      if (response.success) {
        localStorage.setItem('user', JSON.stringify(response.user));
        alert(t('profile.saveSuccess'));
        navigate('/resumes');
      } else {
        // message ist ein i18n-Key (S-06) – übersetzen statt roh anzuzeigen.
        alert(t('profile.saveError') + ': ' + t(response.message ?? 'api.error.server'));
      }
    } catch (error) {
      alert(t('profile.saveError'));
      console.error(error);
    }
  };

  return (
    <div className="mx-auto max-w-5xl rounded-lg bg-white p-6 shadow-md">
      <PageHeader pageTitle={t('resumeList.changeAccess')} pageId={PageId.Login} />
      <div className="flex min-h-screen items-center justify-center bg-gray-100">
        <div className="w-full max-w-md rounded-lg bg-white p-6 shadow-md">
          {/* Loginname */}
          <FormField
            label={
              <>
                {t('login.username')} {requiredMark}
              </>
            }
            htmlFor="loginname"
          >
            <input
              id="loginname"
              type="text"
              value={formData.loginname}
              onChange={(e) => handleFieldChange('loginname', e.target.value)}
              className={getInputClasses(Boolean(errors.loginname))}
              aria-invalid={Boolean(errors.loginname)}
              placeholder={t('login.usernamePlaceholder')}
              required
            />
            {errors.loginname && <div className="text-danger-600 text-sm">{errors.loginname}</div>}
          </FormField>

          {/* E-Mail */}
          <FormField
            label={
              <>
                {t('profile.email')} {requiredMark}
              </>
            }
            htmlFor="email"
          >
            <input
              id="email"
              type="email"
              value={formData.email}
              onChange={(e) => handleFieldChange('email', e.target.value)}
              className={getInputClasses(Boolean(errors.email))}
              aria-invalid={Boolean(errors.email)}
              placeholder={t('profile.email')}
              required
            />
            {errors.email && <div className="text-danger-600 text-sm">{errors.email}</div>}
          </FormField>
          {/* Altes Passwort / Passwort */}
          <FormField
            label={
              <>
                {t('login.password')}
                {requiredMark}
              </>
            }
            htmlFor="oldPassword"
          >
            <input
              id="oldPassword"
              type="password"
              value={formData.oldPassword}
              onChange={(e) => handleFieldChange('oldPassword', e.target.value)}
              className={getInputClasses(Boolean(errors.oldPassword))}
              aria-invalid={Boolean(errors.oldPassword)}
              placeholder={t('login.passwordPlaceholder')}
              required
            />
            {errors.oldPassword && (
              <div className="text-danger-600 text-sm">{errors.oldPassword}</div>
            )}
          </FormField>
          {/* Checkbox Passwort ändern */}
          <div className="flex items-center space-x-2">
            <input
              id="changePassword"
              type="checkbox"
              checked={formData.changePassword}
              onChange={(e) => handleFieldChange('changePassword', e.target.checked)}
            />
            <label htmlFor="changePassword" className="text-sm text-gray-700">
              {t('login.password') + ' ' + t('common.edit')}
            </label>
          </div>

          {/* Neue Passwörter nur wenn gecheckt */}
          {formData.changePassword && (
            <>
              <FormField
                label={
                  <>
                    {t('passwordReset.newPassword')} {requiredMark}
                  </>
                }
                htmlFor="password"
              >
                <input
                  id="password"
                  type="password"
                  value={formData.password}
                  onChange={(e) => handleFieldChange('password', e.target.value)}
                  className={getInputClasses(Boolean(errors.password))}
                  aria-invalid={Boolean(errors.password)}
                  placeholder={t('passwordReset.newPasswordPlaceholder')}
                  required
                />
                {errors.password && (
                  <div className="text-danger-600 text-sm">{errors.password}</div>
                )}
              </FormField>
              <FormField
                label={
                  <>
                    {t('passwordReset.confirmPassword')} {requiredMark}
                  </>
                }
                htmlFor="password2"
              >
                <input
                  id="password2"
                  type="password"
                  value={formData.password2}
                  onChange={(e) => handleFieldChange('password2', e.target.value)}
                  className={getInputClasses(Boolean(errors.password2))}
                  aria-invalid={Boolean(errors.password2)}
                  placeholder={t('passwordReset.confirmPasswordPlaceholder')}
                  required
                />
                {errors.password2 && (
                  <div className="text-danger-600 text-sm">{errors.password2}</div>
                )}
              </FormField>
            </>
          )}

          {/* Submit */}
          <div className="flex flex-wrap justify-between gap-2 pt-4">
            <Button onClick={handleSave} icon={<ButtonIcon icon={faCheck} />}>
              {t('common.save')}
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={handleBack}
              icon={<ButtonIcon icon={faAnglesLeft} />}
            >
              {t('common.back')}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ChangeAccessData;
