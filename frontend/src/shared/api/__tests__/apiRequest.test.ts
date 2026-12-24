// S-06: apiRequest ist der einzige API-Transport – hier wird das Fehlermodell
// festgelegt (ApiError = Status + i18n-Key, nie Rohtext).
import { ApiError, apiRequest, SESSION_UNAUTHORIZED_EVENT } from '../apiRequest';

type FetchMock = jest.Mock<Promise<Response>, [RequestInfo | URL, RequestInit?]>;

const originalFetch = global.fetch;

function responseLike(status: number, body: string): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText: '',
    text: async () => body,
  } as Response;
}

function fetchMock(): FetchMock {
  return global.fetch as FetchMock;
}

beforeEach(() => {
  global.fetch = jest.fn() as unknown as typeof fetch;
});

afterAll(() => {
  global.fetch = originalFetch;
});

describe('apiRequest – Fehlermodell', () => {
  it('meldet nur API-401 und ordnet sie der ursprünglichen Route zu', async () => {
    const listener = jest.fn();

    window.addEventListener(SESSION_UNAUTHORIZED_EVENT, listener);
    window.history.replaceState({ key: 'old' }, '', '/resumes');
    let respond!: (response: Response) => void;

    fetchMock().mockReturnValueOnce(new Promise((resolve) => (respond = resolve)));
    const request = apiRequest('/me').catch(() => undefined);

    window.history.replaceState({}, '', '/privacy');
    respond(responseLike(401, ''));
    await request;
    expect(listener).toHaveBeenCalledTimes(1);
    expect((listener.mock.calls[0][0] as CustomEvent).detail).toEqual({
      route: '/resumes',
      historyKey: 'old',
    });

    fetchMock().mockResolvedValueOnce(responseLike(403, ''));
    await apiRequest('/me').catch(() => undefined);
    fetchMock().mockResolvedValueOnce(responseLike(401, ''));
    await apiRequest('https://example.org/x').catch(() => undefined);
    expect(listener).toHaveBeenCalledTimes(1);
    window.removeEventListener(SESSION_UNAUTHORIZED_EVENT, listener);
    window.history.replaceState({}, '', '/');
  });

  it('401 mit Body-Key → ApiError mit Status und messageKey', async () => {
    fetchMock().mockResolvedValue(
      responseLike(
        401,
        JSON.stringify({ success: false, error: 'backend.error.auth.wrongPassword' })
      )
    );

    const err = await apiRequest('/login', { method: 'POST' }).catch((e: unknown) => e);

    expect(err).toBeInstanceOf(ApiError);
    const apiError = err as ApiError;

    expect(apiError.status).toBe(401);
    expect(apiError.messageKey).toBe('backend.error.auth.wrongPassword');
    // message = Key, damit bestehende t(err.message)-Aufrufe funktionieren
    expect(apiError.message).toBe('backend.error.auth.wrongPassword');
  });

  it('Body "message" ist zweite Quelle für den Key', async () => {
    fetchMock().mockResolvedValue(
      responseLike(400, JSON.stringify({ message: 'backend.error.validation.missingFields' }))
    );

    const err = (await apiRequest('/x').catch((e: unknown) => e)) as ApiError;

    expect(err.status).toBe(400);
    expect(err.messageKey).toBe('backend.error.validation.missingFields');
  });

  it.each([
    [409, 'backend.error.conflict.ambiguousProfile'],
    [409, 'backend.error.conflict.statusChanged'],
    [409, 'backend.error.conflict.statusOutOfSync'],
    [500, 'backend.error.database'],
    [400, 'backend.error.conflict.statusAlreadySet'],
  ])('preserves HTTP %i and error key %s', async (status, key) => {
    fetchMock().mockResolvedValue(
      responseLike(status, JSON.stringify({ success: false, error: key }))
    );

    await expect(
      apiRequest('/changeResumeStatus', { fallbackKey: 'api.error.status_change_failed' })
    ).rejects.toMatchObject({ status, messageKey: key, message: key });
  });

  it('Ohne Body-Key greift fallbackKey', async () => {
    fetchMock().mockResolvedValue(responseLike(500, 'boom'));

    const err = (await apiRequest('/x', { fallbackKey: 'api.error.resume_save_failed' }).catch(
      (e: unknown) => e
    )) as ApiError;

    expect(err.status).toBe(500);
    expect(err.messageKey).toBe('api.error.resume_save_failed');
  });

  it('Ohne Body-Key und ohne fallbackKey greift der Status-Default', async () => {
    fetchMock().mockResolvedValue(responseLike(401, ''));

    const err = (await apiRequest('/x').catch((e: unknown) => e)) as ApiError;

    expect(err.status).toBe(401);
    expect(err.messageKey).toBe('api.error.token_required');
  });

  it('200 mit kaputtem JSON → ApiError(status, api.error.server)', async () => {
    fetchMock().mockResolvedValue(responseLike(200, '<html>Proxy-Fehlerseite</html>'));

    const err = (await apiRequest('/me').catch((e: unknown) => e)) as ApiError;

    expect(err).toBeInstanceOf(ApiError);
    expect(err.status).toBe(200);
    expect(err.messageKey).toBe('api.error.server');
  });

  it('fetch-Reject (Netzwerk) → ApiError mit Status 0 und api.error.network', async () => {
    fetchMock().mockRejectedValue(new TypeError('Failed to fetch'));

    const err = (await apiRequest('/me').catch((e: unknown) => e)) as ApiError;

    expect(err).toBeInstanceOf(ApiError);
    expect(err.status).toBe(0);
    expect(err.messageKey).toBe('api.error.network');
  });

  it('sendet Cookies standardmäßig mit (credentials: include)', async () => {
    fetchMock().mockResolvedValue(responseLike(200, '{}'));

    await apiRequest('/me');

    expect(fetchMock()).toHaveBeenCalledWith(
      'http://localhost:8888/me',
      expect.objectContaining({ credentials: 'include' })
    );
  });

  it('akzeptiert absolute URLs unverändert', async () => {
    fetchMock().mockResolvedValue(responseLike(200, '{}'));

    await apiRequest('https://example.org/api/x');

    expect(fetchMock()).toHaveBeenCalledWith(
      'https://example.org/api/x',
      expect.objectContaining({ credentials: 'include' })
    );
  });

  it('liefert bei Erfolg das parste JSON-Objekt', async () => {
    fetchMock().mockResolvedValue(responseLike(200, JSON.stringify({ success: true })));

    await expect(apiRequest<{ success: boolean }>('/me')).resolves.toEqual({ success: true });
  });
});
