import React from 'react';
import { ChevronDownIcon } from '@heroicons/react/24/solid';
import { useTranslation } from 'react-i18next';

import { isSupportedLanguage } from '../../utils/i18n/languages';

const LanguageSwitcher: React.FC = () => {
  const { i18n } = useTranslation();

  const changeLanguage = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const lng = e.target.value;

    // H-25 (tssecurity:S8475, Browser Storage Poisoning): nur die bekannten
    // Sprachen werden uebernommen - fremde Werte (falsches Event, manipuliertes
    // localStorage) werden ignoriert und weder in i18next noch in localStorage
    // geschrieben.
    if (!isSupportedLanguage(lng)) {
      return;
    }

    i18n.changeLanguage(lng);
    localStorage.setItem('i18nextLng', lng);
  };
  const { t } = useTranslation();

  return (
    <div className="flex items-center">
      <label
        htmlFor="language-switcher"
        className="relative flex min-h-[44px] min-w-[44px] items-center justify-center"
      >
        <span className="sr-only">Select language</span>
        <select
          id="language-switcher"
          aria-label="Select language"
          value={i18n.language}
          onChange={changeLanguage}
          className="header-control focus-visible:outline-primary-500 w-24 appearance-none rounded-md bg-white px-4 py-2 text-sm font-medium leading-5 text-gray-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
        >
          <option value="de">{t('language.de')}</option>
          <option value="en">{t('language.en')}</option>
        </select>
        <ChevronDownIcon
          className="pointer-events-none absolute right-4 h-5 w-5 text-gray-700"
          aria-hidden="true"
        />
      </label>
    </div>
  );
};

export default LanguageSwitcher;
