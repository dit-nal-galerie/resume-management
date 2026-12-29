// src/shared/api/__tests__/queries.test.ts
// S-05: Coverage fuer die API-Wrapper (console.log entfernt, ctx-Parameter
// entfallen). `import.meta.env` wird durch frontend/jest.transform.cjs zu {}
// ersetzt - es gilt deshalb der php-Default 'http://localhost:8888'.

import * as api from '../queries';

const API = 'http://localhost:8888';

const fetchMock = jest.fn();

type FakeInit = {
  ok?: boolean;
  status?: number;
  statusText?: string;
  body?: unknown;
  text?: string;
};

/** Minimaler Response-Doppelgaenger (nur ok/status/text werden gebraucht). */
const fakeResponse = (init: FakeInit = {}): Response => {
  const ok = init.ok ?? true;
  const status = init.status ?? (ok ? 200 : 500);
  const text = init.text ?? (init.body === undefined ? '' : (JSON.stringify(init.body) as string));

  return {
    ok,
    status,
    statusText: init.statusText ?? (ok ? 'OK' : 'Error'),
    text: async () => text,
  } as unknown as Response;
};

const json = (body: unknown, init: Omit<FakeInit, 'body' | 'text'> = {}): Response =>
  fakeResponse({ ...init, body });

const raw = (text: string, ok = true, status = ok ? 200 : 500): Response =>
  fakeResponse({ text, ok, status });

test('keyword save uses PUT and rejects a successful HTTP response without a success envelope', async () => {
  fetchMock.mockResolvedValueOnce(json({ success: false, keywords: ['react'] }));
  await expect(api.saveProfileKeywords(['React'])).rejects.toMatchObject({
    messageKey: 'api.error.server',
  });
  expect(fetchMock).toHaveBeenCalledWith(
    expect.stringContaining('/me/keywords'),
    expect.objectContaining({ method: 'PUT', body: JSON.stringify({ keywords: ['React'] }) })
  );
});

beforeEach(() => {
  fetchMock.mockReset();
  Object.defineProperty(globalThis, 'fetch', {
    value: fetchMock,
    configurable: true,
    writable: true,
  });
});

describe('API-Grundlagen', () => {
  it('API_URL faellt ohne Env auf den php-Default zurueck', () => {
    expect(api.API_URL).toBe('http://localhost:8888');
  });
});

describe('profile photo API', () => {
  it('reads a binary photo and treats a 404 as no photo', async () => {
    const blob = new Blob(['image'], { type: 'image/png' });

    fetchMock.mockResolvedValueOnce({ ok: true, blob: async () => blob });
    await expect(api.getProfilePhoto()).resolves.toBe(blob);
    expect(fetchMock).toHaveBeenCalledWith(`${API}/me/photo`, { credentials: 'include' });
    fetchMock.mockResolvedValueOnce(raw('{"error":"missing"}', false, 404));
    await expect(api.getProfilePhoto()).resolves.toBeNull();
    fetchMock.mockResolvedValueOnce(raw('{"error":"forbidden"}', false, 403));
    await expect(api.getProfilePhoto()).rejects.toThrow('forbidden');
  });

  it('uploads multipart file and deletes using authenticated transport', async () => {
    const file = new File(['image'], 'photo.png', { type: 'image/png' });

    fetchMock.mockResolvedValue(json({ success: true }));
    await api.uploadProfilePhoto(file);
    const init = fetchMock.mock.calls[0][1] as RequestInit;

    expect(init.method).toBe('POST');
    expect(init.credentials).toBe('include');
    expect((init.body as FormData).get('file')).toBe(file);
    expect(init.headers).toBeUndefined();
    await api.deleteProfilePhoto();
    expect(fetchMock).toHaveBeenLastCalledWith(`${API}/me/photo`, {
      method: 'DELETE',
      credentials: 'include',
    });
  });
});

describe('login / logout', () => {
  it('login holt nach dem Cookie das volle Profil', async () => {
    const user = { loginname: 'demo', name: 'Demo', email: 'd@example.org', anrede: 1 };

    fetchMock.mockResolvedValueOnce(json({ name: 'Demo' })).mockResolvedValueOnce(json(user));

    await expect(api.login({ loginname: 'demo', password: 'x' })).resolves.toEqual(user);

    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      `${API}/login`,
      expect.objectContaining({ method: 'POST', credentials: 'include' })
    );
    expect(fetchMock).toHaveBeenNthCalledWith(2, `${API}/me`, expect.anything());
  });

  it('login meldet Fehlerantworten als i18n-Key aus dem Body', async () => {
    // S-06: Key-Prioritaet Body (error/message) -> fallbackKey -> Status-Default.
    // Der Server liefert heute den i18n-Key, nicht den Rohtext.
    fetchMock.mockResolvedValueOnce(
      raw('{"error":"backend.error.auth.wrongPassword"}', false, 401)
    );

    await expect(api.login({ loginname: 'demo', password: 'x' })).rejects.toThrow(
      'backend.error.auth.wrongPassword'
    );
  });

  it('login meldet nicht-JSON-Fehlerseiten ebenfalls als api.error.login_failed', async () => {
    fetchMock.mockResolvedValueOnce(raw('<html>500</html>', false, 500));

    await expect(api.login({ loginname: 'demo', password: 'x' })).rejects.toThrow(
      'api.error.login_failed'
    );
  });

  it('logout ruft /logout auf und wirft nicht', async () => {
    fetchMock.mockResolvedValueOnce(raw(''));

    await expect(api.logout()).resolves.toBeUndefined();
    expect(fetchMock).toHaveBeenCalledWith(
      `${API}/logout`,
      expect.objectContaining({ method: 'POST', credentials: 'include' })
    );
  });

  it('propagates logout errors instead of claiming the session ended', async () => {
    fetchMock.mockResolvedValueOnce(raw('', false, 503));

    await expect(api.logout()).rejects.toMatchObject({ status: 503 });
  });
});

describe('Profil', () => {
  it('getUserProfile liefert das geparste Profil', async () => {
    const user = { loginname: 'demo', name: 'Demo' };

    fetchMock.mockResolvedValueOnce(json(user));

    await expect(api.getUserProfile()).resolves.toEqual(user);
    expect(fetchMock).toHaveBeenCalledWith(`${API}/me`, expect.anything());
  });

  it('getUserProfile wirft bei HTTP-Fehler api.error.user_fetch_failed', async () => {
    fetchMock.mockResolvedValueOnce(raw('', false, 401));

    await expect(api.getUserProfile()).rejects.toThrow('api.error.user_fetch_failed');
  });

  it('kaputtes JSON laesst parseJsonResponse api.error.server werfen', async () => {
    fetchMock.mockResolvedValueOnce(raw('kein-json'));

    await expect(api.getUserProfile()).rejects.toThrow('api.error.server');
  });

  it('updateUserData speichert und liefert das Profil zurueck', async () => {
    const user = { loginname: 'demo', name: 'Neu' };

    fetchMock.mockResolvedValueOnce(json(user));

    await expect(api.updateUserData(user as never)).resolves.toEqual(user);
    expect(fetchMock).toHaveBeenCalledWith(`${API}/createOrUpdateUser`, expect.anything());
  });

  it('updateUserData wirft bei HTTP-Fehler den fallbackKey (kein Rohtext)', async () => {
    // S-06: statusText ist Rohtext und wird nicht mehr verwendet.
    fetchMock.mockResolvedValueOnce(
      fakeResponse({ ok: false, status: 400, statusText: 'Bad Request', body: {} })
    );

    await expect(api.updateUserData({} as never)).rejects.toThrow('api.error.user_update_failed');
  });

  it('getUserAnredeAndName liefert Name und Anrede-Text', async () => {
    fetchMock.mockResolvedValueOnce(json({ name: 'Demo', anredeText: 'db.salutation.mr' }));

    await expect(api.getUserAnredeAndName()).resolves.toEqual({
      name: 'Demo',
      anredeText: 'db.salutation.mr',
    });
  });

  it('getUserAnredeAndName wirft bei HTTP-Fehler', async () => {
    fetchMock.mockResolvedValueOnce(raw('', false, 500));

    await expect(api.getUserAnredeAndName()).rejects.toThrow('api.error.user_fetch_failed');
  });
});

describe('Passwort-Reset', () => {
  it('requestPasswordReset liefert die ApiResponse', async () => {
    fetchMock.mockResolvedValueOnce(json({ success: true }));

    await expect(api.requestPasswordReset('a@b.de', 'demo')).resolves.toEqual({ success: true });
    expect(fetchMock).toHaveBeenCalledWith(
      `${API}/request-password-reset`,
      expect.objectContaining({ method: 'POST' })
    );
  });

  it('requestPasswordReset wirft bei HTTP-Fehler', async () => {
    fetchMock.mockResolvedValueOnce(raw('', false, 404));

    await expect(api.requestPasswordReset('a@b.de', 'demo')).rejects.toThrow(
      'api.error.password_reset_request_failed'
    );
  });

  it('resetPassword liefert die ApiResponse', async () => {
    fetchMock.mockResolvedValueOnce(json({ success: true }));

    await expect(api.resetPassword({ token: 't', password: 'p' })).resolves.toEqual({
      success: true,
    });
  });

  it('resetPassword wirft bei HTTP-Fehler', async () => {
    fetchMock.mockResolvedValueOnce(raw('', false, 400));

    await expect(api.resetPassword({ token: 't', password: 'p' })).rejects.toThrow(
      'api.error.password_reset_failed'
    );
  });

  it('validateToken encodiert das Token in der Query', async () => {
    fetchMock.mockResolvedValueOnce(json({ success: true }));

    await expect(api.validateToken('a b')).resolves.toEqual({ success: true });
    expect(fetchMock).toHaveBeenCalledWith(
      `${API}/validate-token?token=a%20b`,
      expect.objectContaining({ method: 'GET' })
    );
  });

  it('validateToken wirft bei HTTP-Fehler', async () => {
    fetchMock.mockResolvedValueOnce(raw('', false, 401));

    await expect(api.validateToken('t')).rejects.toThrow('api.error.token_invalid');
  });
});

describe('updateAccessData', () => {
  it('liefert die Serverantwort bei Erfolg', async () => {
    fetchMock.mockResolvedValueOnce(json({ success: true, message: 'ok' }));

    await expect(api.updateAccessData({ email: 'a@b.de' })).resolves.toEqual({
      success: true,
      message: 'ok',
    });
  });

  it('liefert success:false bei HTTP-Fehler', async () => {
    // Wichtig: der Fehlerpfad parst den Body zuerst - leeres JSON wirft
    // api.error.server, deshalb hier ein gueltiger (aber fehlgeschlagener) Body.
    fetchMock.mockResolvedValueOnce(
      fakeResponse({ ok: false, status: 400, body: { success: false } })
    );

    await expect(api.updateAccessData({})).resolves.toEqual({
      success: false,
      message: 'api.error.access_save_failed',
    });
  });

  it('liefert success:false mit api.error.network bei Netzwerkfehler', async () => {
    // S-06: nie der Rohtext des fetch-Fehlers, immer der i18n-Key.
    fetchMock.mockRejectedValueOnce(new Error('offline'));

    await expect(api.updateAccessData({})).resolves.toEqual({
      success: false,
      message: 'api.error.network',
    });
  });

  it('liefert success:false mit api.error.server bei kaputtem JSON', async () => {
    fetchMock.mockResolvedValueOnce(raw('kein-json'));

    await expect(api.updateAccessData({})).resolves.toEqual({
      success: false,
      message: 'api.error.server',
    });
  });
});

describe('Woerterbuecher', () => {
  it('getStates liefert die Liste', async () => {
    fetchMock.mockResolvedValueOnce(json([{ stateid: 1, text: 'state.new' }]));

    await expect(api.getStates()).resolves.toEqual([{ stateid: 1, text: 'state.new' }]);
    expect(fetchMock).toHaveBeenCalledWith(`${API}/getStates`, expect.anything());
  });

  it('getStates wirft bei HTTP-Fehler api.error.server', async () => {
    fetchMock.mockResolvedValueOnce(raw('', false, 500));

    await expect(api.getStates()).rejects.toThrow('api.error.server');
  });

  it('getAnrede liefert die Liste', async () => {
    fetchMock.mockResolvedValueOnce(json([{ id: 1, text: 'db.salutation.mr' }]));

    await expect(api.getAnrede()).resolves.toEqual([{ id: 1, text: 'db.salutation.mr' }]);
    expect(fetchMock).toHaveBeenCalledWith(`${API}/getAnrede`, expect.anything());
  });

  it('getAnrede wirft bei HTTP-Fehler api.error.server', async () => {
    fetchMock.mockResolvedValueOnce(raw('', false, 500));

    await expect(api.getAnrede()).rejects.toThrow('api.error.server');
  });
});

describe('Resumes', () => {
  it('getResumesWithUsers liefert die Liste', async () => {
    fetchMock.mockResolvedValueOnce(json([{ resumeId: 1 }]));

    await expect(api.getResumesWithUsers()).resolves.toEqual([{ resumeId: 1 }]);
  });

  it('getResumesWithUsers wirft bei HTTP-Fehler', async () => {
    fetchMock.mockResolvedValueOnce(raw('', false, 500));

    await expect(api.getResumesWithUsers()).rejects.toThrow('api.error.resume_fetch_failed');
  });

  it('updateOrCreateResume speichert und liefert den aktuellen Status', async () => {
    const resume = { resumeId: 1, position: 'Dev' };
    const response = { success: true, resumeId: 1, stateId: 2 };

    fetchMock.mockResolvedValueOnce(json(response));

    await expect(api.updateOrCreateResume(resume as never)).resolves.toEqual(response);
  });

  it('updateOrCreateResume wirft bei HTTP-Fehler', async () => {
    fetchMock.mockResolvedValueOnce(raw('', false, 400));

    await expect(api.updateOrCreateResume({} as never)).rejects.toThrow(
      'api.error.resume_save_failed'
    );
  });

  it('updateOrCreateResume erhält den Profilkonflikt bei HTTP 409', async () => {
    const error = 'backend.error.conflict.ambiguousProfile';

    fetchMock.mockResolvedValueOnce(json({ success: false, error }, { ok: false, status: 409 }));
    await expect(api.updateOrCreateResume({} as never)).rejects.toMatchObject({
      status: 409,
      messageKey: error,
    });
  });
});

describe('getResumeById (Fallback-Kette)', () => {
  const params = { resumeId: 7, refId: 3 };

  it('nimmt das erste URL-Muster bei Erfolg', async () => {
    fetchMock.mockResolvedValueOnce(json({ resumeId: 7 }));

    await expect(api.getResumeById(params)).resolves.toEqual({ resumeId: 7 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe(`${API}/resume/7?ref=3`);
  });

  it('nutzt den Controller-Alias nur bei explizit fehlender Route', async () => {
    fetchMock
      .mockResolvedValueOnce(
        json({ error: 'backend.error.notFound.route' }, { ok: false, status: 404 })
      )
      .mockResolvedValueOnce(json({ resumeId: 7 }));

    await expect(api.getResumeById(params)).resolves.toEqual({ resumeId: 7 });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[1][0]).toBe(`${API}/getResumeById/7?refId=3`);
  });

  it.each([
    [401, 'backend.error.auth.unauthorized'],
    [404, 'backend.error.notFound.resumeNotFound'],
    [404, 'api.error.server'],
    [403, 'api.error.token_required'],
    [500, 'api.error.server'],
  ])('propagiert HTTP %s (%s) ohne weitere Anfrage', async (status, key) => {
    fetchMock.mockResolvedValueOnce(
      key.startsWith('backend.')
        ? json({ error: key }, { ok: false, status })
        : raw('', false, status)
    );
    await expect(api.getResumeById(params)).rejects.toMatchObject({ status, messageKey: key });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('propagiert Netzwerkfehler und kaputtes JSON ohne Wiederholung', async () => {
    fetchMock.mockRejectedValueOnce(new Error('netz')).mockResolvedValueOnce(raw('kein-json'));
    await expect(api.getResumeById(params)).rejects.toMatchObject({
      status: 0,
      messageKey: 'api.error.network',
    });
    await expect(api.getResumeById(params)).rejects.toMatchObject({
      status: 200,
      messageKey: 'api.error.server',
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('propagiert Fehler des Alias unverändert', async () => {
    fetchMock
      .mockResolvedValueOnce(
        json({ error: 'backend.error.notFound.route' }, { ok: false, status: 404 })
      )
      .mockResolvedValueOnce(
        json({ error: 'backend.error.notFound.resumeNotFound' }, { ok: false, status: 404 })
      );
    await expect(api.getResumeById(params)).rejects.toMatchObject({
      status: 404,
      messageKey: 'backend.error.notFound.resumeNotFound',
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});

describe('getHistoryByResumeId (Fallback-Kette)', () => {
  const params = { resumeId: 7, refId: 3 };

  it('nimmt das erste URL-Muster bei Erfolg', async () => {
    fetchMock.mockResolvedValueOnce(json([{ historyid: 1 }]));

    await expect(api.getHistoryByResumeId(params)).resolves.toEqual([{ historyid: 1 }]);
    expect(fetchMock.mock.calls[0][0]).toBe(`${API}/resume/7/history?ref=3`);
  });

  it('springt zum POST-Muster, wenn die Get-Muster scheitern', async () => {
    fetchMock
      .mockResolvedValueOnce(raw('', false, 404))
      .mockResolvedValueOnce(raw('', false, 404))
      .mockResolvedValueOnce(json([{ historyid: 1 }]));

    await expect(api.getHistoryByResumeId(params)).resolves.toEqual([{ historyid: 1 }]);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(fetchMock.mock.calls[2][0]).toBe(`${API}/getHistoryByResumeId`);
  });

  it('wirft api.error.history_fetch_failed, wenn alle Muster scheitern', async () => {
    fetchMock.mockRejectedValue(new Error('netz'));

    await expect(api.getHistoryByResumeId(params)).rejects.toThrow(
      'api.error.history_fetch_failed'
    );
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
});

describe('Status, Kontakte, Firmen', () => {
  it('changeResumeStatus liefert die ApiResponse', async () => {
    const response = { success: true, message: 'backend.success.status.changed', stateId: 2 };

    fetchMock.mockResolvedValueOnce(json(response));

    await expect(
      api.changeResumeStatus({ resumeId: 1, stateId: 2, expectedStateId: 1, date: '2026-12-07' })
    ).resolves.toEqual(response);
    expect(fetchMock).toHaveBeenCalledWith(
      `${API}/changeResumeStatus`,
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ resumeId: 1, stateId: 2, expectedStateId: 1, date: '2026-12-07' }),
      })
    );
  });

  it.each(['backend.error.conflict.ambiguousProfile', 'backend.error.conflict.statusChanged'])(
    'changeResumeStatus erhält den 409-Fehlerschlüssel %s',
    async (error) => {
      fetchMock.mockResolvedValueOnce(json({ success: false, error }, { ok: false, status: 409 }));
      await expect(
        api.changeResumeStatus({ resumeId: 1, stateId: 2, expectedStateId: 1, date: '2026-12-07' })
      ).rejects.toMatchObject({ status: 409, messageKey: error });
    }
  );

  it('changeResumeStatus wirft bei HTTP-Fehler', async () => {
    fetchMock.mockResolvedValueOnce(raw('', false, 400));

    await expect(
      api.changeResumeStatus({ resumeId: 1, stateId: 2, expectedStateId: 1, date: '2026-12-07' })
    ).rejects.toThrow('api.error.status_change_failed');
  });

  it('createOrUpdateContact speichert den Kontakt', async () => {
    const contact = { contactid: 1, vorname: 'A', name: 'B' };

    fetchMock.mockResolvedValueOnce(json(contact));

    await expect(api.createOrUpdateContact(contact as never)).resolves.toEqual(contact);
  });

  it('createOrUpdateContact wirft bei HTTP-Fehler', async () => {
    fetchMock.mockResolvedValueOnce(raw('', false, 400));

    await expect(api.createOrUpdateContact({} as never)).rejects.toThrow(
      'api.error.contact_save_failed'
    );
  });

  it('getCompanies baut die isRecruter-Query', async () => {
    fetchMock.mockResolvedValueOnce(json([]));

    await expect(api.getCompanies(true)).resolves.toEqual([]);
    expect(fetchMock.mock.calls[0][0]).toBe(`${API}/companies?isRecruter=true`);
  });

  it('getCompanies defaultet isRecruter auf false', async () => {
    fetchMock.mockResolvedValueOnce(json([]));

    await expect(api.getCompanies()).resolves.toEqual([]);
    expect(fetchMock.mock.calls[0][0]).toBe(`${API}/companies?isRecruter=false`);
  });

  it('getCompanies wirft bei HTTP-Fehler', async () => {
    fetchMock.mockResolvedValueOnce(raw('', false, 500));

    await expect(api.getCompanies()).rejects.toThrow('api.error.company_fetch_failed');
  });

  it('getContacts baut ref/company-Query', async () => {
    fetchMock.mockResolvedValueOnce(json([{ contactid: 1 }]));

    await expect(api.getContacts({ refId: 5, companyId: 9 })).resolves.toEqual([{ contactid: 1 }]);
    expect(fetchMock.mock.calls[0][0]).toBe(`${API}/contacts?ref=5&company=9`);
  });

  it('getContacts wirft bei HTTP-Fehler', async () => {
    fetchMock.mockResolvedValueOnce(raw('', false, 500));

    await expect(api.getContacts({ refId: 5, companyId: 9 })).rejects.toThrow(
      'api.error.contact_fetch_failed'
    );
  });
});

describe('Consent (S-03)', () => {
  const consent = {
    necessary: true,
    analytics: false,
    decidedAt: '2026-12-07',
    withdrawnAt: null,
    version: 1,
  };

  it('getMeConsent meldet 401 als auth:false (kein Fehler)', async () => {
    fetchMock.mockResolvedValueOnce(raw('', false, 401));

    await expect(api.getMeConsent()).resolves.toEqual({ auth: false });
    expect(fetchMock).toHaveBeenCalledWith(`${API}/me/consent`, expect.anything());
  });

  it('getMeConsent liefert Einwilligung bei Erfolg', async () => {
    fetchMock.mockResolvedValueOnce(json({ success: true, consent }));

    await expect(api.getMeConsent()).resolves.toEqual({ auth: true, consent });
  });

  it('getMeConsent wirft bei sonstigem HTTP-Fehler', async () => {
    fetchMock.mockResolvedValueOnce(raw('', false, 500));

    await expect(api.getMeConsent()).rejects.toThrow('api.error.server');
  });

  it('saveMeConsent postet analytics+version und liefert die Einwilligung', async () => {
    fetchMock.mockResolvedValueOnce(json({ success: true, consent }));

    await expect(api.saveMeConsent(true, 3)).resolves.toEqual(consent);
    expect(fetchMock).toHaveBeenCalledWith(
      `${API}/me/consent`,
      expect.objectContaining({ method: 'POST', body: '{"analytics":true,"version":3}' })
    );
  });

  it('saveMeConsent wirft bei HTTP-Fehler', async () => {
    fetchMock.mockResolvedValueOnce(raw('', false, 500));

    await expect(api.saveMeConsent(false, 1)).rejects.toThrow('api.error.server');
  });

  it('readConsentResponse wirft den Serverfehler (success:false)', async () => {
    fetchMock.mockResolvedValueOnce(json({ success: false, error: 'consent.expired' }));

    await expect(api.saveMeConsent(false, 1)).rejects.toThrow('consent.expired');
  });

  it('readConsentResponse faellt ohne error-Feld auf api.error.server zurueck', async () => {
    fetchMock.mockResolvedValueOnce(json({ success: false }));

    await expect(api.saveMeConsent(false, 1)).rejects.toThrow('api.error.server');
  });

  it('withdrawMeConsent liefert die historisierte Einwilligung', async () => {
    fetchMock.mockResolvedValueOnce(json({ success: true, consent: null }));

    await expect(api.withdrawMeConsent()).resolves.toBeNull();
    expect(fetchMock).toHaveBeenCalledWith(
      `${API}/me/consent/withdraw`,
      expect.objectContaining({ method: 'POST' })
    );
  });

  it('withdrawMeConsent wirft bei HTTP-Fehler', async () => {
    fetchMock.mockResolvedValueOnce(raw('', false, 500));

    await expect(api.withdrawMeConsent()).rejects.toThrow('api.error.server');
  });
});
