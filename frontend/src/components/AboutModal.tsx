import React from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';

import Button from './ui/Button';
import Modal from './ui/Modal';

interface AboutModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const AboutModal: React.FC<AboutModalProps> = ({ isOpen, onClose }) => {
  const { t } = useTranslation();

  // Hilfsfunktion für Array-Übersetzungen
  const getArray = (key: string) => {
    const arr = t(key, { returnObjects: true });

    return Array.isArray(arr) ? (arr as string[]) : [];
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="lg"
      title={t('about.title')}
      footer={
        <Button variant="secondary" onClick={onClose}>
          {t('common.close')}
        </Button>
      }
    >
      <p className="mb-4 text-gray-700">{t('about.intro')}</p>

      <h3 className="mb-2 mt-6 text-lg font-semibold">{t('about.features_title')}</h3>
      <ul className="list-inside list-disc text-gray-700">
        {getArray('about.features').map((item, i) => (
          <li key={i}>{item}</li>
        ))}
      </ul>

      <h3 className="mb-2 mt-6 text-lg font-semibold">{t('about.tech_title')}</h3>
      <ul className="list-inside list-disc text-gray-700">
        {getArray('about.technologies').map((item, i) => (
          <li key={i}>{item}</li>
        ))}
      </ul>

      <h3 className="mb-2 mt-6 text-lg font-semibold">{t('about.ai_title')}</h3>
      <p className="text-gray-700">{t('about.ai_text')}</p>

      <h3 className="mb-2 mt-6 text-lg font-semibold">{t('about.target_title')}</h3>
      <p className="text-gray-700">{t('about.target_intro')}</p>
      <ul className="list-inside list-disc text-gray-700">
        {getArray('about.targets').map((item, i) => (
          <li key={i}>{item}</li>
        ))}
      </ul>

      {/* Rechtliche Seiten (S-02): immer erreichbar, auch ohne Login */}
      <div className="mt-6 flex flex-wrap items-center gap-4 border-t border-gray-200 pt-4">
        <Link
          to="/privacy"
          onClick={onClose}
          className="text-primary-600 hover:text-primary-800 inline-flex min-h-11 items-center text-sm underline"
        >
          {t('common.privacy')}
        </Link>
        <Link
          to="/impressum"
          onClick={onClose}
          className="text-primary-600 hover:text-primary-800 inline-flex min-h-11 items-center text-sm underline"
        >
          {t('common.impressum')}
        </Link>
      </div>
    </Modal>
  );
};
