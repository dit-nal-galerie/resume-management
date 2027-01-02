import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';

import ProfileForm from './ProfileForm';
import ProfilePhoto from './ProfilePhoto';
import { useProfilePhoto } from './useProfilePhoto';
import { getUserProfile, updateUserData } from '../../shared/api/queries';
import { useAnrede, useTitles } from '../../features/dictionaries/hooks';
import LoginForm from '../login/LoginForm';
import ButtonIcon from '../ui/ButtonIcon';
import Button from '../ui/Button';
import SectionCard from '../ui/SectionCard';
import { faCheck } from '@fortawesome/free-solid-svg-icons';
import { User } from '../../../../interfaces';
import { isEmailLike } from '../../utils/validation';

const Profile = () => {
  const checkIsNew = () => {
    const searchParams = new URLSearchParams(location.search);
    const isNew = searchParams.get('isNew');

    return isNew === 'true';
  };
  const { t } = useTranslation();
  // const [storedUser, setStoredUser] = useState<User | null>(null);
  const navigate = useNavigate();
  const location = useLocation();
  const isNew = checkIsNew();
  const photo = useProfilePhoto(!isNew);
  const [savedProfile, setSavedProfile] = useState<string | null>(null);
  const [formData, setFormData] = useState<User>({
    loginname: '',
    password: '',
    password2: '',
    name: '',
    email: '',
    anrede: 0,
    title: 0,
    city: '',
    street: '',
    houseNumber: '',
    postalCode: '',
    phone: '',
    mobile: '',
  });

  const [serverError, setServerError] = useState<string | null>(null);
  const [isSuccess, setIsSuccess] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    const fetchProfile = async () => {
      if (!isNew) {
        const data = await getUserProfile();

        // Teilweise /me-Antworten dürfen anrede nicht auf undefined setzen -
        // sonst verliert das Select seinen Wert und zeigt die erste Option an.
        setFormData((prev) => ({
          ...prev,
          ...data,
          anrede: Number(data.anrede) || 0,
          title: Number(data.title) || 0,
        }));
      }
    };

    // H-25 (ts:S9383): kein floating Promise - ein Ablehnungs-Fehler landet,
    // wie vorher auch, nur in der Konsole; das Formular bleibt unveraendert.
    fetchProfile().catch((error) => {
      console.error('Error loading profile:', error);
    });
  }, []);

  const validateForm = () => {
    const newErrors: Record<string, string> = {};

    if (!formData.password) {
      newErrors.password = t('validation.required');
    }
    if (!formData.loginname) {
      newErrors.loginname = t('validation.required');
    }

    if (!formData.email) {
      newErrors.email = t('validation.required');
    } else if (!isEmailLike(formData.email)) {
      newErrors.email = t('validation.email');
    }

    if (isNew) {
      if (formData.password !== formData.password2) {
        newErrors.password2 = t('profileEdit.passwordsNoMatch');
      }
      if (!formData.password2) {
        newErrors.password2 = t('validation.required');
      }
    } else {
      // if (!formData.name) {
      //   newErrors.name = t('validation.required');
      // }
      // if (!formData.anrede) {
      //   newErrors.anrede = t('validation.required');
      // }
      // if (!formData.city) {
      //   newErrors.city = t('validation.required');
      // }
      // if (!formData.postalCode) {
      //   newErrors.postalCode = t('validation.required');
      // }
      // if (!formData.street) {
      //   newErrors.street = t('validation.required');
      // }
      // if (!formData.houseNumber) {
      //   newErrors.houseNumber = t('validation.required');
      // }
    }

    setFormErrors(newErrors); // Fehler speichern!

    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    if (isLoading || photo.busy || !titleOptions?.length || !validateForm()) {
      return;
    }

    // const userId = getUserId();

    try {
      setIsLoading(true);
      setServerError(null);
      // console.log('formData', JSON.stringify(formData));
      const payload = { ...formData, isNew };
      const snapshot = JSON.stringify(payload);

      if (savedProfile !== snapshot) {
        await updateUserData(payload);
        setSavedProfile(snapshot);
      }
      try {
        await photo.save();
      } catch {
        setServerError(t('profilePhoto.partialSaveError'));

        return;
      }

      setTimeout(() => {
        setIsSuccess(false);
        if (!isNew) {
          navigate('/resumes');
        } else {
          navigate('/login');
        }
      }, 3000);
    } catch (error) {
      setServerError(t('common.serverError'));
      console.error('Error saving profile:', error);
    } finally {
      setIsLoading(false);
    }
  };
  const [anredeOptions, setAnredeOptions] = useState<{ id: number; text: string }[]>([]);
  const { data: anredeData } = useAnrede();
  const { data: titleOptions, isError: titlesError } = useTitles();

  // Anrede-Wörterbuch (staleTime 10 Min.) in die Select-Optionen übernehmen
  useEffect(() => {
    if (anredeData) {
      setAnredeOptions(anredeData);
    }
  }, [anredeData]);
  const handleFieldChange = (field: keyof User, value: string | number): void => {
    setFormData((prevState) => ({
      ...prevState,
      [field]: value,
    }));
  };

  return (
    <div className="mx-auto max-w-5xl rounded-lg bg-white p-3 shadow-md sm:p-6">
      <div className="mx-auto max-w-3xl py-6">
        {isSuccess && (
          <div className="border-success-400 bg-success-100 text-success-700 mb-4 rounded border px-4 py-3">
            {t('profile.saveSuccess')}
          </div>
        )}

        {serverError && (
          <div
            role="alert"
            className="border-danger-400 bg-danger-100 text-danger-700 mb-4 rounded border px-4 py-3"
          >
            {serverError}
          </div>
        )}
        {(titlesError || (titleOptions && titleOptions.length === 0)) && (
          <div role="alert">{t('profile.titlesLoadError')}</div>
        )}

        {!isNew && <ProfilePhoto photo={photo} disabled={isLoading} />}
        <SectionCard>
          <form onSubmit={handleSubmit} className="space-y-6">
            <fieldset disabled={isLoading} className="min-w-0 space-y-6">
              <LoginForm
                loginname={formData.loginname}
                password={formData.password ?? ''}
                password2={formData.password2 ?? ''}
                onChange={handleFieldChange}
                readonlyLoginname={!isNew}
                showPassword2={isNew}
                errors={formErrors}
              />
              <ProfileForm
                formData={formData}
                anredeOptions={anredeOptions}
                titleOptions={titleOptions}
                titleDisabled={!titleOptions?.length}
                onChange={handleFieldChange}
                errors={formErrors}
              />
            </fieldset>

            <div className="mt-6 flex flex-wrap justify-between gap-2">
              <Button
                type="button"
                variant="secondary"
                disabled={isLoading}
                onClick={() => navigate(!isNew ? '/resumes' : '/login')}
              >
                {t('common.cancel')}
              </Button>

              <Button
                type="submit"
                disabled={photo.busy || !titleOptions?.length}
                loading={isLoading}
                icon={<ButtonIcon icon={faCheck} />}
              >
                {isLoading ? t('common.loading') : t('common.save')}
              </Button>
            </div>
          </form>
        </SectionCard>
      </div>
    </div>
  );
};

export default Profile;
