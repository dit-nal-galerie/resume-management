import React from 'react';
import ApiErrorAlert from '../../components/ui/ApiErrorAlert';
import { PageLoader } from '../../components/ui/Loader';
import { useProtectedSession } from './useProtectedSession';
import ProtectedContent from './ProtectedContent';

/** Checks protected routes before rendering and handles subsequent session loss. */
const ProtectedSession: React.FC<React.PropsWithChildren> = ({ children }) => {
  const { status, error, retry, preserve, mountKey } = useProtectedSession();

  if (status === 'loading' && !preserve) return <PageLoader />;
  if (status === 'error' && !preserve)
    return <ApiErrorAlert messageKey={error ?? 'api.error.server'} onRetry={retry} />;

  return (
    <>
      {preserve && (
        <div data-session-loader>
          {status === 'error' ? (
            <ApiErrorAlert messageKey={error ?? 'api.error.server'} onRetry={retry} />
          ) : (
            <PageLoader />
          )}
        </div>
      )}
      <ProtectedContent key={mountKey} hidden={preserve}>
        {children}
      </ProtectedContent>
    </>
  );
};

export default ProtectedSession;
