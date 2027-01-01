import { expect, test } from '@playwright/test';

const api = 'http://127.0.0.1:43178';
const pdf = Buffer.from('%PDF-1.4\n% real-stack attachment\n%%EOF\n');

test('registers a run-scoped account and exercises owned education attachment', async ({
  request,
  page,
}) => {
  const marker = process.env.REAL_STACK_MARKER;
  const loginname = process.env.REAL_STACK_LOGIN;
  const password = process.env.REAL_STACK_PASSWORD;
  const email = process.env.REAL_STACK_EMAIL;

  if (!marker || !loginname || !password || !email)
    throw new Error('Missing real-stack environment');

  const registration = await request.post(`${api}/createOrUpdateUser`, {
    data: {
      isNew: true,
      loginname,
      password,
      password2: password,
      email,
      name: marker,
      anrede: 1,
    },
  });

  expect(registration.status()).toBe(201);
  const authenticated = await request.post(`${api}/login`, {
    data: { loginname, password },
  });

  expect(authenticated.ok()).toBe(true);
  const profileResponse = await request.get(`${api}/me`);

  expect(profileResponse.status()).toBe(200);
  const identity = Number((await profileResponse.json()).loginid);

  expect(Number.isSafeInteger(identity) && identity > 0).toBe(true);
  const headers = { 'X-Expected-Login-Id': String(identity) };
  const entryResponse = await request.post(`${api}/me/education`, {
    headers,
    data: {
      category: 'Schule',
      institution: marker,
      field_of_study: 'real-stack',
      qualification: 'real-stack',
      start_date: '2020-01-01',
      end_date: null,
    },
  });

  expect(entryResponse.status()).toBe(201);
  const entryId = Number((await entryResponse.json()).entry.id);

  expect(Number.isSafeInteger(entryId) && entryId > 0).toBe(true);
  const filesPath = `${api}/me/education/${entryId}/files`;
  const uploaded = await request.post(filesPath, {
    headers,
    multipart: { file: { name: `${marker}.pdf`, mimeType: 'application/pdf', buffer: pdf } },
  });

  expect(uploaded.status()).toBe(201);
  const listResponse = await request.get(filesPath, { headers });

  expect(listResponse.ok()).toBe(true);
  const files = (await listResponse.json()).files as Array<{ id: number; name: string }>;

  expect(files).toHaveLength(1);
  expect(files[0].name).toBe(`${marker}.pdf`);
  const fileId = Number(files[0].id);

  expect(Number.isSafeInteger(fileId) && fileId > 0).toBe(true);
  const download = await request.get(`${filesPath}/${files[0].id}`, { headers });

  expect(download.ok()).toBe(true);
  expect(await download.body()).toEqual(pdf);

  await page.addInitScript(() => {
    localStorage.setItem('i18nextLng', 'de');
    localStorage.setItem(
      'consent.v1',
      JSON.stringify({ necessary: true, analytics: false, ts: Date.now(), version: 1 })
    );
  });
  await page.goto('/login');
  await page.getByLabel(/benutzername|loginname/i).fill(loginname);
  await page.getByLabel(/^passwort$/i).fill(password);
  await page.getByRole('button', { name: /anmelden/i }).click();
  await expect(page).toHaveURL(/resumes/);
  await page.goto('/career');
  const educationSection = page.locator('section').filter({
    has: page.getByRole('heading', { name: 'Schule', exact: true }),
  });

  await expect(educationSection.getByText(marker)).toBeVisible();
  const educationSqlCheck = async () => {
    const response = await request.get(`${api}/__real_stack_education_check`, {
      headers: {
        ...headers,
        'X-Expected-Entry-Id': String(entryId),
        'X-Expected-File-Id': String(fileId),
      },
    });

    expect(response.status()).toBe(200);

    return response.json();
  };

  expect(await educationSqlCheck()).toEqual({
    ids: [entryId],
    file: { id: fileId, contentLength: pdf.length },
  });

  // Obtain the browser session's guard before the isolated focus observation.
  const sessionCheck = await page.context().request.get(`${api}/me`);

  expect(sessionCheck.status()).toBe(200);
  const checkedProfile = await sessionCheck.json();

  expect(Number(checkedProfile.loginid)).toBe(identity);
  expect(checkedProfile.sid).toMatch(/^[A-Za-z0-9_-]{43}$/);
  const navigations: string[] = [];
  const onNavigation = (frame: import('@playwright/test').Frame) => {
    if (frame === page.mainFrame()) navigations.push(frame.url());
  };

  page.on('framenavigated', onNavigation);
  const focusRequests: string[] = [];
  const onRequest = (req: import('@playwright/test').Request) => {
    if (new URL(req.url()).pathname === '/me' && req.method() === 'GET') {
      focusRequests.push(req.url());
    }
  };

  // Synthetic event only: headless does not reliably expose an OS tab focus change.
  // Observe requests immediately, without intercepting or initiating another action.
  page.on('request', onRequest);
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await page.waitForTimeout(1000);
  page.off('request', onRequest);
  expect(focusRequests).toEqual([]);
  await expect(educationSection.getByText(marker)).toBeVisible();
  await expect(page.locator('[data-session-loader]')).toHaveCount(0);
  page.once('dialog', (confirmation) => confirmation.accept());
  const educationDeleted = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === `/me/education/${entryId}` &&
      response.request().method() === 'DELETE'
  );

  await educationSection.getByRole('button', { name: `Löschen ${marker}` }).click();
  const educationDeleteResponse = await educationDeleted;

  expect(educationDeleteResponse.status()).toBe(200);
  expect(educationDeleteResponse.request().headers()['x-expected-login-id']).toBe(String(identity));
  expect(educationDeleteResponse.request().headers()['x-expected-session-id']).toBe(
    checkedProfile.sid
  );
  await expect(educationSection.getByText('Noch keine Einträge.')).toBeVisible();
  await expect(educationSection.getByText(marker)).toHaveCount(0);
  await expect(page.getByRole('alert')).toHaveCount(0);
  expect(navigations).toEqual([]);
  page.off('framenavigated', onNavigation);
  expect(await educationSqlCheck()).toEqual({ ids: [], file: null });
  const section = page.locator('section').filter({
    has: page.getByRole('heading', { name: 'Arbeit', exact: true }),
  });

  await expect(section.getByText('Noch keine Einträge.')).toBeVisible();
  await section.getByRole('button', { name: /Hinzufügen/ }).click();
  const dialog = page.getByRole('dialog');

  await dialog.getByLabel('Arbeitgeber').fill(marker);
  await dialog.getByLabel('Position').fill('real-stack');
  await dialog.getByLabel('Aufgaben').fill('real-stack');
  await dialog.getByLabel('Startdatum').fill('2020-01-01');
  const created = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === '/me/experience' &&
      response.request().method() === 'POST'
  );

  await dialog.getByRole('button', { name: 'Speichern' }).click();
  const createResponse = await created;

  expect(createResponse.status()).toBe(201);
  const experienceId = Number((await createResponse.json()).entry.id);

  expect(Number.isSafeInteger(experienceId) && experienceId > 0).toBe(true);
  await expect(section.getByText(marker)).toBeVisible();
  const sqlCheck = async () => {
    const response = await request.get(`${api}/__real_stack_experience_check`, {
      headers: { ...headers, 'X-Expected-Entry-Id': String(experienceId) },
    });

    expect(response.status()).toBe(200);

    return (await response.json()).ids;
  };

  expect(await sqlCheck()).toEqual([experienceId]);
  page.once('dialog', (confirmation) => confirmation.accept());
  const deleted = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === `/me/experience/${experienceId}` &&
      response.request().method() === 'DELETE'
  );

  await section.getByRole('button', { name: `Löschen ${marker}` }).click();
  expect((await deleted).status()).toBe(200);
  await expect(section.getByText('Noch keine Einträge.')).toBeVisible();
  await expect(section.getByText(marker)).toHaveCount(0);
  expect(await sqlCheck()).toEqual([]);
  await page.goto('/skills');
  type SkillsPhase = 'create-list' | 'create-skill' | 'delete';
  type NavigationEvent = {
    phase: SkillsPhase;
    type: 'framenavigated' | 'document-request';
    mainFrame: boolean;
    origin: string;
    path: string;
  };
  let phase: SkillsPhase = 'create-list';
  const navigationEvents: NavigationEvent[] = [];
  let droppedNavigationEvents = 0;
  const recordNavigation = (type: NavigationEvent['type'], url: string, mainFrame: boolean) => {
    if (navigationEvents.length >= 100) {
      droppedNavigationEvents += 1;

      return;
    }
    let origin = '[unavailable]';
    let path = '[redacted]';

    try {
      const parsed = new URL(url);

      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') origin = parsed.origin;
      // Arbitrary paths may themselves contain tokens or user data.
      if (parsed.pathname === '/skills') path = '/skills';
    } catch {
      // Never include an unparseable URL in diagnostics.
    }
    navigationEvents.push({ phase, type, mainFrame, origin, path });
  };

  page.on('framenavigated', (frame) => {
    recordNavigation('framenavigated', frame.url(), frame === page.mainFrame());
  });
  page.on('request', (request) => {
    if (request.resourceType() === 'document') {
      recordNavigation('document-request', request.url(), request.frame() === page.mainFrame());
    }
  });
  try {
    const skills = page.locator('section').filter({
      has: page.getByRole('heading', { name: 'Sonstige', exact: true }),
    });
    const listCreated = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === '/me/skill-lists' &&
        response.request().method() === 'POST'
    );

    await skills.getByRole('button', { name: 'Liste hinzufügen' }).click();
    const listResponseCreated = await listCreated;

    expect(listResponseCreated.status()).toBe(201);
    const listId = Number((await listResponseCreated.json()).list.id);

    expect(Number.isSafeInteger(listId) && listId > 0).toBe(true);
    phase = 'create-skill';
    await skills.getByLabel('Fähigkeiten (durch Komma getrennt)').fill(marker);
    const skillCreated = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === `/me/skill-lists/${listId}/items/batch` &&
        response.request().method() === 'POST'
    );

    await skills.getByRole('button', { name: 'Fähigkeiten hinzufügen' }).click();
    const skillCreateResponse = await skillCreated;

    expect(skillCreateResponse.status()).toBe(201);
    const skillId = Number((await skillCreateResponse.json()).items[0].id);

    expect(Number.isSafeInteger(skillId) && skillId > 0).toBe(true);
    await expect(skills.getByText(marker, { exact: true })).toBeVisible();
    const skillSqlCheck = async () => {
      const response = await request.get(`${api}/__real_stack_skill_check`, {
        headers: { ...headers, 'X-Expected-Entry-Id': String(skillId) },
      });

      expect(response.status()).toBe(200);

      return (await response.json()).ids;
    };

    expect(await skillSqlCheck()).toEqual([skillId]);
    phase = 'delete';
    page.once('dialog', (confirmation) => confirmation.accept());
    const skillDeleted = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === `/me/skill-items/${skillId}` &&
        response.request().method() === 'DELETE'
    );

    await skills.getByRole('button', { name: `Fähigkeit ${marker} entfernen` }).click();
    expect((await skillDeleted).status()).toBe(200);
    await expect(skills.getByText(marker, { exact: true })).toHaveCount(0);
    await expect(skills.locator('ul')).toHaveCount(1);
    await expect(skills.locator('ul > li')).toHaveCount(0);
    expect(await skillSqlCheck()).toEqual([]);
    expect(
      navigationEvents.filter((event) => event.phase === 'delete' && event.mainFrame),
      'Unexpected main-frame navigation or document request during skill deletion'
    ).toEqual([]);
    expect(droppedNavigationEvents, 'Navigation diagnostics exceeded their limit').toBe(0);
  } finally {
    await test.info().attach('skills-navigation-diagnostics', {
      body: JSON.stringify(
        {
          'create-list': navigationEvents.filter((event) => event.phase === 'create-list'),
          'create-skill': navigationEvents.filter((event) => event.phase === 'create-skill'),
          delete: navigationEvents.filter((event) => event.phase === 'delete'),
          droppedNavigationEvents,
        },
        null,
        2
      ),
      contentType: 'application/json',
    });
  }
});
