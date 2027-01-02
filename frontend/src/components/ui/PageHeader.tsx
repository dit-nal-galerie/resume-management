import React, { useEffect, useState } from 'react';
import { Menu, MenuButton, MenuItem, MenuItems } from '@headlessui/react';
import { ChevronDownIcon } from '@heroicons/react/24/solid';
import LanguageSwitcher from './LanguageSwitcher';
import ButtonIcon from './ButtonIcon';
import Button from './Button';
import { faPlus } from '@fortawesome/free-solid-svg-icons';
import { useTranslation } from 'react-i18next';

import { useNavigate } from 'react-router-dom';
import { PageId } from './PageId';
import { AboutModal } from '../AboutModal';
import { getUserAnredeAndName, UserAnredeName } from '../../shared/api/queries';
import { formatNameWithTitle } from '../../utils/formatNameWithTitle';
import { useSessionIdentity } from '../../shared/auth/sessionIdentity';
import { useLogoutAction } from '../../shared/auth/useLogoutAction';
import { sessionGeneration, subscribeSessionChanges } from '../../shared/auth/sessionChanges';
import KeywordsModal from '../profile/KeywordsModal';

interface PageHeaderProps {
  pageTitle: string;
  pageId: PageId;
}

const menuItemClassName =
  'w-full !justify-start text-left data-[focus]:bg-gray-100 data-[focus]:ring-2 data-[focus]:ring-inset data-[focus]:ring-primary-600';

const PageHeader: React.FC<PageHeaderProps> = ({ pageTitle, pageId }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { status: logoutStatus, hasFailure: logoutFailed, performLogout } = useLogoutAction();
  const sessionIdentity = useSessionIdentity();
  const [storedUser, setStoredUser] = useState<UserAnredeName | null>(null);
  const [isKeywordsOpen, setIsKeywordsOpen] = useState(false);

  useEffect(() => {
    let active = true;
    const generation = sessionGeneration();
    const unsubscribe = subscribeSessionChanges(() => {
      setStoredUser(null);
      setIsKeywordsOpen(false);
    });

    getUserAnredeAndName()
      .then((user) => {
        if (active && generation === sessionGeneration()) setStoredUser(user);
      })
      .catch(() => {
        if (active) setStoredUser(null);
      });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const [isAboutOpen, setIsAboutOpen] = useState(false);
  const showAccountActions =
    (sessionIdentity !== undefined || Boolean(storedUser)) && pageId !== PageId.Login;

  return (
    <>
      <header className="sticky top-0 z-20 flex w-full shrink-0 flex-wrap items-center justify-between gap-2 rounded-lg bg-gray-800 p-2 text-white">
        <h2 className="min-w-0 break-words text-lg font-semibold sm:text-xl">
          {pageTitle}
          {pageId === PageId.ResumeList && storedUser
            ? ` - ${[storedUser.anredeText ? t(storedUser.anredeText) : '', formatNameWithTitle(storedUser.name, storedUser.titleKey && storedUser.titleKey !== 'profile.title.none' ? t(storedUser.titleKey) : '', storedUser.titlePosition)].filter(Boolean).join(' ')}`
            : ''}
        </h2>
        <div className="flex flex-wrap items-center justify-end gap-2 sm:gap-4">
          <LanguageSwitcher />
          <Menu as="div" className="relative inline-block text-left">
            <MenuButton className="header-control focus-visible:outline-primary-500 inline-flex w-full items-center justify-center gap-2 rounded-md bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2">
              {t('resumeList.menu')}
              <ChevronDownIcon className="h-5 w-5 shrink-0" aria-hidden="true" />
            </MenuButton>
            {/* Das Menü ist ein viewport-begrenztes Overlay; nur seine Einträge scrollen bei Platzmangel. */}
            <MenuItems
              anchor={{ to: 'bottom end', gap: 8, padding: 8 }}
              className="z-50 w-48 overscroll-contain rounded-md bg-white shadow-lg ring-1 ring-black ring-opacity-5 focus:outline-none"
            >
              <div className="py-1">
                {showAccountActions && (
                  <>
                    {pageId !== PageId.ResumeEdit && (
                      <MenuItem
                        as={Button}
                        variant="ghost"
                        className={menuItemClassName}
                        icon={<ButtonIcon icon={faPlus} />}
                        onClick={() => navigate('/resume/0')}
                      >
                        {t('resumeList.newResume')}
                      </MenuItem>
                    )}
                    {pageId !== PageId.Career && (
                      <MenuItem
                        as={Button}
                        variant="ghost"
                        className={menuItemClassName}
                        onClick={() => navigate('/career')}
                      >
                        {t('career.title')}
                      </MenuItem>
                    )}
                    {pageId !== PageId.Skills && (
                      <MenuItem
                        as={Button}
                        variant="ghost"
                        className={menuItemClassName}
                        onClick={() => navigate('/skills')}
                      >
                        {t('skills.title')}
                      </MenuItem>
                    )}
                    <MenuItem
                      as={Button}
                      variant="ghost"
                      className={menuItemClassName}
                      onClick={() => setIsKeywordsOpen(true)}
                    >
                      {t('profileKeywords.menu')}
                    </MenuItem>
                    {pageId !== PageId.ResumeList && (
                      <MenuItem
                        as={Button}
                        variant="ghost"
                        className={menuItemClassName}
                        onClick={() => navigate('/resumes')}
                      >
                        {t('navigation.resumes')}
                      </MenuItem>
                    )}
                    {pageId !== PageId.Profile && (
                      <MenuItem
                        as={Button}
                        variant="ghost"
                        className={menuItemClassName}
                        onClick={() => navigate('/profile')}
                      >
                        {t('resumeList.editProfile')}
                      </MenuItem>
                    )}
                    {pageId !== PageId.ResumeEdit && (
                      <MenuItem
                        as={Button}
                        variant="ghost"
                        className={menuItemClassName}
                        onClick={() => navigate('/changeaccess')}
                      >
                        {t('resumeList.changeAccess')}
                      </MenuItem>
                    )}
                    <MenuItem
                      as={Button}
                      variant="ghost"
                      className={menuItemClassName}
                      disabled={logoutStatus === 'pending'}
                      onClick={() => void performLogout()}
                    >
                      {t('common.logout')}
                    </MenuItem>
                  </>
                )}
                <MenuItem
                  as={Button}
                  variant="ghost"
                  className={menuItemClassName}
                  onClick={() => setIsAboutOpen(true)}
                >
                  {t('common.about')}
                </MenuItem>
              </div>
            </MenuItems>
          </Menu>
        </div>
      </header>
      {logoutFailed && (
        <div
          role="alert"
          className="flex flex-wrap items-center gap-2 rounded-lg border border-red-700 bg-red-50 p-3 text-sm text-red-900"
        >
          <p className="min-w-0 flex-1">{t('login.logoutFailed')}</p>
          <button
            type="button"
            disabled={logoutStatus === 'pending'}
            className="min-h-11 rounded border border-red-800 px-3 font-semibold"
            onClick={() => void performLogout()}
          >
            {t('login.retryLogout')}
          </button>
        </div>
      )}
      <AboutModal isOpen={isAboutOpen} onClose={() => setIsAboutOpen(false)} />
      {isKeywordsOpen && showAccountActions && (
        <KeywordsModal onClose={() => setIsKeywordsOpen(false)} />
      )}
    </>
  );
};

export default PageHeader;
