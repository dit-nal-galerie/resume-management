import React from 'react';
import { useTranslation } from 'react-i18next';
import { Link, matchPath, useLocation } from 'react-router-dom';
import PageHeader from './PageHeader';
import { PageId } from './PageId';

const AppLayout: React.FC<React.PropsWithChildren> = ({ children }) => {
  const { t } = useTranslation();
  const { pathname, search } = useLocation();
  const mainRef = React.useRef<HTMLElement>(null);

  React.useLayoutEffect(() => {
    if (mainRef.current) mainRef.current.scrollTop = 0;
  }, [pathname]);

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
  } else if (pathname === '/career') {
    pageId = PageId.Career;
    title = t('career.title');
  } else if (pathname === '/skills') {
    pageId = PageId.Skills;
    title = t('skills.title');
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
    <div className="flex h-screen flex-col gap-1 overflow-hidden bg-gray-200 p-2 supports-[height:100dvh]:h-[100dvh]">
      <PageHeader key={`${pathname}${search}`} pageTitle={title} pageId={pageId} />
      <div className="min-h-0 min-w-0 flex-1 overflow-hidden rounded-lg border border-gray-300 bg-gray-50">
        <main
          ref={mainRef}
          tabIndex={0}
          className="focus-visible:ring-primary-600 flex h-full min-w-0 flex-col overflow-y-auto rounded-[inherit] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset [&>*]:w-full [&>*]:min-w-0 [&>*]:shrink-0"
        >
          {children}
        </main>
      </div>
      <footer className="sticky bottom-0 z-10 flex w-full shrink-0 items-center justify-between gap-2 rounded-lg bg-gray-800 p-2 text-sm text-white">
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
