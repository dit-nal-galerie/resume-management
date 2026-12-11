import React from 'react';
import { useTranslation } from 'react-i18next';

import { isSupportedLanguage } from '../../utils/i18n/languages';
import SelectControl from './SelectControl';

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
        <SelectControl
          id="language-switcher"
          aria-label="Select language"
          value={i18n.language}
          onChange={changeLanguage}
          compact
          className="header-control focus-visible:outline-primary-500 w-24 rounded-md bg-white py-2 text-sm font-medium leading-5 text-gray-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2"
        >
          <option value="de">{t('language.de')}</option>
          <option value="en">{t('language.en')}</option>
        </SelectControl>
      </label>
    </div>
  );
};

export default LanguageSwitcher;
