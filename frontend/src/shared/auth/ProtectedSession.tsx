import React from 'react';
import ApiErrorAlert from '../../components/ui/ApiErrorAlert';
import { PageLoader } from '../../components/ui/Loader';
import { useProtectedSession } from './useProtectedSession';

/** Checks protected routes before rendering and handles subsequent session loss. */
const ProtectedSession: React.FC<React.PropsWithChildren> = ({ children }) => {
  const { status, error, retry } = useProtectedSession();

  if (status === 'loading') return <PageLoader />;
  if (status === 'error')
    return <ApiErrorAlert messageKey={error ?? 'api.error.server'} onRetry={retry} />;

  return <>{children}</>;
};

export default ProtectedSession;
