import React from 'react';
import { faAnglesLeft } from '@fortawesome/free-solid-svg-icons';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import Button from '../ui/Button';
import ButtonIcon from '../ui/ButtonIcon';

type Props = {
  variant: 'primary' | 'ghost';
  disabled?: boolean;
};

export function BackToLoginButton({ variant, disabled }: Props) {
  const { t } = useTranslation();
  const navigate = useNavigate();

  return (
    <Button
      variant={variant}
      disabled={disabled}
      onClick={() => navigate('/login')}
      icon={<ButtonIcon icon={faAnglesLeft} />}
    >
      {t('navigation.backToLogin')}
    </Button>
  );
}
