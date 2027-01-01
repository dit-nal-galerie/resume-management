import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Link, useLocation } from 'react-router-dom';
import { ApiError, SESSION_UNAUTHORIZED_EVENT } from '../../api/apiRequest';
import { getUserProfile } from '../../api/queries';
import ProtectedSession from '../ProtectedSession';
import { beginSessionChange } from '../sessionChanges';

jest.mock('../../api/queries', () => ({ getUserProfile: jest.fn() }));
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

const getProfile = getUserProfile as jest.Mock;
const clients: QueryClient[] = [];

function Page() {
  const location = useLocation();

  return (
    <>
      <div data-testid="location">
        {location.pathname}
        {location.search}
      </div>
      <div data-testid="session-lost">{String(Boolean(location.state?.sessionLost))}</div>
      <Link to="/login">Public page</Link>
      <Link to="/resumes">Resumes</Link>
      <ProtectedSession>
        <div>Page content</div>
      </ProtectedSession>
    </>
  );
}

function renderPage(route: string) {
  window.history.replaceState({ key: 'initial' }, '', route);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });

  clients.push(client);
  client.setQueryData(['private'], 'cached');
  const clear = jest.spyOn(client, 'clear');

  const result = render(
    <QueryClientProvider client={client}>
      <BrowserRouter>
        <Page />
      </BrowserRouter>
    </QueryClientProvider>
  );

  return { ...result, client, clear };
}

function unauthorized(route: string, historyKey: string | undefined) {
  act(() => {
    window.dispatchEvent(
      new CustomEvent(SESSION_UNAUTHORIZED_EVENT, { detail: { route, historyKey } })
    );
  });
}

beforeEach(() => {
  getProfile.mockReset();
  getProfile.mockResolvedValue({ loginid: 1 });
});

afterEach(() => {
  cleanup();
  clients.splice(0).forEach((client) => client.clear());
});

describe('protected session', () => {
  it.each(['/profile', '/profile?isNew=false', '/resumes', '/resume/42', '/changeaccess'])(
    'checks %s before showing its content',
    async (route) => {
      let resolve!: (value: object) => void;

      getProfile.mockReturnValueOnce(new Promise((done) => (resolve = done)));
      renderPage(route);

      expect(screen.getByRole('status')).toBeInTheDocument();
      expect(screen.queryByText('Page content')).not.toBeInTheDocument();
      await act(async () => resolve({ loginid: 1 }));
      expect(await screen.findByText('Page content')).toBeInTheDocument();
      expect(getProfile).toHaveBeenCalledTimes(1);
    }
  );

  it.each(['/login', '/profile?isNew=true'])(
    'does not check or redirect on the public route %s',
    (route) => {
      const { clear } = renderPage(route);

      unauthorized(route, 'initial');

      expect(screen.getByText('Page content')).toBeInTheDocument();
      expect(screen.getByTestId('location')).toHaveTextContent(route);
      expect(getProfile).not.toHaveBeenCalled();
      expect(clear).not.toHaveBeenCalled();
    }
  );

  it('clears cached private data and replaces the route when the initial check returns 401', async () => {
    getProfile.mockRejectedValueOnce(new ApiError(401, 'api.error.token_required'));
    const historyLength = window.history.length;
    const { client, clear } = renderPage('/profile');

    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/login'));
    expect(screen.getByTestId('session-lost')).toHaveTextContent('true');
    expect(window.history.length).toBe(historyLength);
    expect(clear).toHaveBeenCalledTimes(1);
    expect(client.getQueryData(['private'])).toBeUndefined();
  });

  it('clears private cache on a non-401 error and requires a successful check before retrying', async () => {
    getProfile.mockRejectedValueOnce(new ApiError(503, 'api.error.network'));
    let resolve!: (value: object) => void;

    getProfile.mockReturnValueOnce(new Promise((done) => (resolve = done)));
    const { clear, client } = renderPage('/profile');

    expect(await screen.findByRole('alert')).toHaveTextContent('api.error.network');
    expect(screen.queryByText('Page content')).not.toBeInTheDocument();
    expect(clear).toHaveBeenCalledTimes(1);
    expect(client.getQueryData(['private'])).toBeUndefined();
    fireEvent.click(screen.getByRole('button', { name: 'errorBoundary.retry' }));
    expect(screen.queryByText('Page content')).not.toBeInTheDocument();
    await act(async () => resolve({ loginid: 2 }));
    expect(await screen.findByText('Page content')).toBeInTheDocument();
    expect(getProfile).toHaveBeenCalledTimes(2);
    expect(client.getQueryData(['private'])).toBeUndefined();
    expect(screen.getByTestId('location')).toHaveTextContent('/profile');
  });

  it('uses the server error fallback for unexpected check failures', async () => {
    getProfile.mockRejectedValueOnce(new Error('unexpected'));
    const { clear, client } = renderPage('/resumes');

    expect(await screen.findByRole('alert')).toHaveTextContent('api.error.server');
    expect(screen.queryByText('Page content')).not.toBeInTheDocument();
    expect(clear).toHaveBeenCalledTimes(1);
    expect(client.getQueryData(['private'])).toBeUndefined();
    expect(screen.getByTestId('location')).toHaveTextContent('/resumes');
  });

  it('ignores stale unauthorized events but handles one for the current route and history entry', async () => {
    const { client, clear } = renderPage('/profile?tab=details');

    await screen.findByText('Page content');

    unauthorized('/profile?tab=old', 'initial');
    unauthorized('/profile?tab=details', 'old-key');

    expect(clear).not.toHaveBeenCalled();
    expect(screen.getByTestId('location')).toHaveTextContent('/profile?tab=details');

    const historyLength = window.history.length;

    unauthorized('/profile?tab=details', 'initial');
    expect(screen.getByTestId('location')).toHaveTextContent('/login');
    expect(screen.getByTestId('session-lost')).toHaveTextContent('true');
    expect(window.history.length).toBe(historyLength);
    expect(clear).toHaveBeenCalledTimes(1);

    expect(client.getQueryData(['private'])).toBeUndefined();
  });

  it('ignores a late 401 from a check after navigating away', async () => {
    let reject!: (error: Error) => void;

    getProfile.mockReturnValueOnce(new Promise((_resolve, fail) => (reject = fail)));
    const { clear } = renderPage('/profile');

    fireEvent.click(screen.getByRole('link', { name: 'Public page' }));
    expect(screen.getByTestId('location')).toHaveTextContent('/login');
    await act(async () => reject(new ApiError(401, 'api.error.token_required')));

    expect(screen.getByTestId('session-lost')).toHaveTextContent('false');
    expect(clear).not.toHaveBeenCalled();
  });

  it('does not recheck on focus and keeps the existing data visible', async () => {
    const { client } = renderPage('/profile');

    await screen.findByText('Page content');
    fireEvent.focus(window);
    expect(getProfile).toHaveBeenCalledTimes(1);
    expect(client.getQueryData(['private'])).toBe('cached');
    expect(screen.getByText('Page content')).toBeVisible();
  });

  it('clears private data and navigates to login on a delivered logout', async () => {
    const { client } = renderPage('/profile');

    await screen.findByText('Page content');
    act(() => {
      for (const phase of ['start', 'end']) {
        window.dispatchEvent(
          new StorageEvent('storage', {
            key: 'resume-session-change',
            newValue: JSON.stringify({
              id: 'remote-logout-protected-test',
              nonce: `remote-logout-protected-test:${phase}`,
              phase,
              ...(phase === 'end' ? { outcome: 'logout' } : {}),
            }),
          })
        );
      }
    });
    expect(client.getQueryData(['private'])).toBeUndefined();
    expect(screen.getByTestId('location')).toHaveTextContent('/login');
    expect(screen.getByTestId('session-lost')).toHaveTextContent('true');
  });

  it('navigates on a locally completed logout without treating login transitions as logout', async () => {
    const { client } = renderPage('/profile');

    await screen.findByText('Page content');
    let finish!: (outcome?: 'logout') => void;

    await act(async () => {
      finish = await beginSessionChange();
      finish();
    });
    await screen.findByText('Page content');
    expect(screen.getByTestId('location')).toHaveTextContent('/profile');
    client.setQueryData(['private'], 'new data');
    await act(async () => {
      finish = await beginSessionChange();
      finish('logout');
    });
    expect(client.getQueryData(['private'])).toBeUndefined();
    expect(screen.getByTestId('location')).toHaveTextContent('/login');
  });
});
