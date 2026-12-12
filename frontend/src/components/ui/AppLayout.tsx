import React from 'react';
import { useTranslation } from 'react-i18next';
import { Link, matchPath, useLocation } from 'react-router-dom';
import PageHeader from './PageHeader';
import { PageId } from './PageId';

const AppLayout: React.FC<React.PropsWithChildren> = ({ children }) => {
  const { t } = useTranslation();
  const { pathname, search } = useLocation();
  let pageId = PageId.Login;
  let title = t('login.title');

  if (pathname === '/profile') {
    pageId = PageId.Profile;
    title =
      new URLSearchParams(search).get('isNew') === 'true'
        ? t('profileEdit.create_profile')
        : `${t('profile.title')} ${t('common.edit')}`;
  } else if (pathname === '/resumes') {
    pageId = PageId.ResumeList;
    title = t('resumeList.title');
  } else if (matchPath('/resume/:resumeId', pathname)) {
    pageId = PageId.ResumeEdit;
    const id = matchPath('/resume/:resumeId', pathname)?.params.resumeId;

    title = Number(id) > 0 ? t('resumeEdit.editTitle') : t('resumeEdit.createTitle');
  } else if (pathname === '/changeaccess' || pathname === '/reset-password') {
    title = t('resumeList.changeAccess');
  } else if (pathname === '/restore') {
    title = t('passwordReset.requestTitle');
  } else if (pathname === '/privacy' || pathname === '/impressum') {
    pageId = PageId.Legal;
    title = t(pathname === '/privacy' ? 'common.privacy' : 'common.impressum');
  }

  return (
    <div className="flex min-h-screen flex-col">
      <PageHeader key={`${pathname}${search}`} pageTitle={title} pageId={pageId} />
      <main className="min-w-0 flex-1">{children}</main>
      <footer className="sticky bottom-0 z-10 flex w-full items-center justify-between gap-2 bg-gray-800 p-2 text-sm text-white">
        <span>© {new Date().getFullYear()}</span>
        <Link
          className="flex min-h-11 min-w-11 items-center justify-center underline"
          to="/privacy"
        >
          {t('common.privacy')}
        </Link>
        <Link
          className="flex min-h-11 min-w-11 items-center justify-center underline"
          to="/impressum"
        >
          {t('common.impressum')}
        </Link>
      </footer>
    </div>
  );
};

export default AppLayout;
