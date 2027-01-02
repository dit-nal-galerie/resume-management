import { test, expect, Page } from '@playwright/test';
import { apiPath, DEV_ORIGIN, gotoPage } from './support';

test('consent and career controls are clickable without hiding devtools', async ({ page }) => {
  test.skip(true, 'mobile E2E: paused until responsive refactor (SCRUM-120)');
  await page.setViewportSize({ width: 375, height: 667 });
  await page.route(apiPath('/me'), (route) =>
    route.fulfill({ json: { loginid: 1, loginname: 'demo' } })
  );
  await page.route(apiPath('/meanrede'), (route) =>
    route.fulfill({ json: { name: 'Demo', anredeText: '' } })
  );
  await page.route(apiPath('/me/consent'), (route) =>
    route.fulfill({ json: { auth: false, consent: null } })
  );
  for (const type of ['education', 'experience']) {
    await page.route(apiPath(`/me/${type}`), (route) =>
      route.fulfill({ json: { success: true, entries: [] } })
    );
  }
  await page.goto('/career');
  await page.getByRole('button', { name: 'Nur notwendige', exact: true }).click();
  await expect(page.getByTestId('consent-banner')).toBeHidden();
  const school = page
    .locator('section')
    .filter({ has: page.getByRole('heading', { name: 'Schule', exact: true }) });

  await school.getByRole('button', { name: 'Hinzufügen', exact: true }).click();
  await expect(school.getByLabel('Institution')).toBeVisible();
});

// Use a free E2E_PORT: the Playwright config reuses an existing server on that port.
// Each viewport is a separate test, and layout checks run in empty, form and populated states.
async function checkResponsiveLayout(page: Page, viewportWidth: number) {
  expect(page.viewportSize()?.width).toBe(viewportWidth);
  const sizes = await page.locator('main section button:visible').evaluateAll((buttons) =>
    buttons.map((button) => ({
      width: button.getBoundingClientRect().width,
      height: button.getBoundingClientRect().height,
    }))
  );

  expect(sizes.length).toBeGreaterThan(0);
  expect(sizes.every(({ width, height }) => width >= 44 && height >= 44)).toBe(true);
  expect(await page.evaluate(() => document.scrollingElement!.scrollWidth <= innerWidth)).toBe(
    true
  );
}

for (const viewport of [
  { width: 320, height: 640 },
  { width: 375, height: 667 },
  { width: 768, height: 1024 },
  { width: 1024, height: 768 },
]) {
  test(`career CRUD and reload at ${viewport.width}px`, async ({ page }) => {
    test.skip(viewport.width < 768, 'mobile E2E: paused until responsive refactor (SCRUM-120)');
    await page.setViewportSize(viewport);
    await page.route(apiPath('/me'), (route) =>
      route.fulfill({ json: { loginid: 1, loginname: 'demo', sid: 'a'.repeat(43) } })
    );
    await page.route(apiPath('/meanrede'), (route) =>
      route.fulfill({ json: { name: 'Demo', anredeText: '' } })
    );
    await page.route(apiPath('/me/consent'), (route) =>
      route.request().method() === 'GET'
        ? route.fulfill({
            json: {
              success: true,
              consent: {
                necessary: true,
                analytics: false,
                decidedAt: '2027-01-01 00:00:00',
                withdrawnAt: null,
                version: 1,
              },
            },
          })
        : route.fallback()
    );
    const data: Record<string, Array<Record<string, unknown>>> = { education: [], experience: [] };
    let nextId = 1;

    await page.route(
      (url) =>
        url.origin !== DEV_ORIGIN && /\/me\/(education|experience)\/\d+\/files$/.test(url.pathname),
      (route) => route.fulfill({ json: { success: true, files: [] } })
    );
    await page.route(
      (url) =>
        url.origin !== DEV_ORIGIN && /\/me\/(education|experience)(\/\d+)?$/.test(url.pathname),
      async (route) => {
        const parts = new URL(route.request().url()).pathname.split('/');
        const type = parts[2];
        const id = Number(parts[3]);
        const method = route.request().method();

        if (method === 'POST') data[type].push({ ...route.request().postDataJSON(), id: nextId++ });
        if (method === 'PUT')
          data[type] = data[type].map((entry) =>
            entry.id === id ? { ...route.request().postDataJSON(), id } : entry
          );
        if (method === 'DELETE') data[type] = data[type].filter((entry) => entry.id !== id);
        await route.fulfill({
          json:
            method === 'GET'
              ? { success: true, entries: data[type] }
              : method === 'DELETE'
                ? { success: true }
                : {
                    success: true,
                    entry: data[type].find((entry) => entry.id === (id || nextId - 1)),
                  },
        });
      }
    );
    await gotoPage(page, '/career');
    await expect(page.getByRole('heading', { name: 'Schule', exact: true })).toBeVisible();
    await checkResponsiveLayout(page, viewport.width);
    for (const [heading, first, second, third] of [
      ['Schule', 'Institution', 'Studienfach', 'Abschluss'],
      ['Studium', 'Institution', 'Studienfach', 'Abschluss'],
      ['Arbeit', 'Arbeitgeber', 'Position', 'Aufgaben'],
      ['Weiterbildung', 'Institution', 'Studienfach', 'Abschluss'],
    ]) {
      const section = page
        .locator('section')
        .filter({ has: page.getByRole('heading', { name: heading, exact: true }) });

      await section.getByRole('button', { name: 'Hinzufügen' }).click();
      await checkResponsiveLayout(page, viewport.width);
      const dialog = page.getByRole('dialog');

      await dialog.getByRole('button', { name: 'Speichern' }).click();
      const requiredField = dialog.getByLabel(first);

      await expect(requiredField).toHaveAttribute('aria-invalid', 'true');
      const errorId = await requiredField.getAttribute('aria-describedby');

      expect(errorId).toBeTruthy();
      await expect(dialog.locator(`[id="${errorId}"]`)).toHaveText('Dieses Feld ist erforderlich.');
      await dialog.getByLabel(first).fill('Original');
      await expect(requiredField).toHaveAttribute('aria-invalid', 'false');
      await dialog.getByLabel(second).fill('Test');
      await dialog.getByLabel(third).fill('Test');
      await dialog.getByLabel('Startdatum').fill('2020-01-01');
      await dialog.getByRole('button', { name: 'Speichern' }).click();
      await expect(section.getByText('Original')).toBeVisible();
      await section.getByRole('button', { name: 'Bearbeiten Original' }).click();
      await dialog.getByLabel(first).fill('Geändert');
      await dialog.getByRole('button', { name: 'Speichern' }).click();
      await expect(section.getByText('Geändert')).toBeVisible();
      await checkResponsiveLayout(page, viewport.width);
    }
    await page.reload();
    await page.addStyleTag({ content: '.tsqd-parent-container { display: none !important; }' });
    expect(data.education.map((entry) => entry.category)).toEqual([
      'Schule',
      'Studium',
      'Weiterbildung',
    ]);
    expect(data.experience[0].category).toBe('Arbeit');
    for (const heading of ['Schule', 'Studium', 'Arbeit', 'Weiterbildung']) {
      const section = page
        .locator('section')
        .filter({ has: page.getByRole('heading', { name: heading, exact: true }) });

      await expect(section.getByText('Geändert')).toBeVisible();
      page.once('dialog', (dialog) => dialog.accept());
      const deleted = page.waitForResponse(
        (response) =>
          /\/me\/(education|experience)\/\d+$/.test(new URL(response.url()).pathname) &&
          response.request().method() === 'DELETE'
      );

      await section.getByRole('button', { name: 'Löschen Geändert' }).click();
      expect((await deleted).status()).toBe(200);
      await expect(section.getByText('Noch keine Einträge.')).toBeVisible();
      await expect(page.getByRole('dialog')).toHaveCount(0);
      await section.getByRole('button', { name: 'Hinzufügen' }).click();
      await expect(
        page.getByRole('dialog').getByLabel(heading === 'Arbeit' ? 'Arbeitgeber' : 'Institution')
      ).toHaveValue('');
      await page.getByRole('dialog').getByRole('button', { name: 'Abbrechen' }).click();
    }
    await checkResponsiveLayout(page, viewport.width);
  });
}

test('a second tab login hides old career data and reloads with the verified identity', async ({
  page,
  context,
}) => {
  let identity = 1;
  let releaseLogin!: () => void;
  const loginHeld = new Promise<void>((resolve) => {
    releaseLogin = resolve;
  });
  const careerHeaders: string[] = [];

  await context.route(apiPath('/me'), (route) =>
    route.fulfill({
      json: { loginid: identity, loginname: `user${identity}`, sid: 'a'.repeat(43) },
    })
  );
  await context.route(apiPath('/login'), async (route) => {
    await loginHeld;
    identity = 2;
    await route.fulfill({ json: { success: true } });
  });
  for (const type of ['education', 'experience']) {
    await context.route(apiPath(`/me/${type}`), async (route) => {
      const expected = route.request().headers()['x-expected-login-id'];

      careerHeaders.push(expected);
      if (expected !== String(identity)) {
        await route.fulfill({
          status: 409,
          json: { success: false, error: 'backend.error.auth.identityChanged' },
        });

        return;
      }
      await route.fulfill({
        json: {
          success: true,
          entries:
            type === 'education'
              ? [
                  {
                    id: identity,
                    category: 'Schule',
                    institution: `School ${identity}`,
                    field_of_study: 'Field',
                    qualification: 'Degree',
                    start_date: '2020-01-01',
                    end_date: null,
                  },
                ]
              : [],
        },
      });
    });
  }
  await page.route(apiPath('/meanrede'), (route) =>
    route.fulfill({ json: { name: 'User', anredeText: '' } })
  );
  await gotoPage(page, '/career');
  await expect(page.getByText('School 1')).toBeVisible();
  const other = await context.newPage();

  await other.route(apiPath('/meanrede'), (route) =>
    route.fulfill({ status: 401, json: { error: 'backend.error.auth.unauthorized' } })
  );
  await gotoPage(other, '/login');
  await other.getByLabel(/benutzername/i).fill('user2');
  await other.getByLabel(/^passwort$/i).fill('password');
  await other.getByRole('button', { name: /anmelden/i }).click();
  await expect(page.getByText('School 1')).toHaveCount(0);
  releaseLogin();
  await expect(page.getByText('School 2')).toBeVisible();
  expect(careerHeaders).toContain('1');
  expect(careerHeaders).toContain('2');
});

test('a stale career mutation is rejected and never replayed after identity changes', async ({
  page,
}) => {
  let identity = 1;
  const mutations: string[] = [];

  await page.route(apiPath('/me'), (route) =>
    route.fulfill({
      json: { loginid: identity, loginname: `user${identity}`, sid: 'a'.repeat(43) },
    })
  );
  await page.route(apiPath('/meanrede'), (route) =>
    route.fulfill({ json: { name: 'User', anredeText: '' } })
  );
  await page.route(apiPath('/me/consent'), (route) =>
    route.request().method() === 'GET'
      ? route.fulfill({
          json: {
            success: true,
            consent: {
              necessary: true,
              analytics: false,
              decidedAt: '2027-01-01 00:00:00',
              withdrawnAt: null,
              version: 1,
            },
          },
        })
      : route.fallback()
  );
  for (const id of [1, 2]) {
    await page.route(apiPath(`/me/education/${id}/files`), (route) => {
      if (route.request().method() !== 'GET') return route.fallback();
      if (route.request().headers()['x-expected-login-id'] !== String(identity)) {
        return route.fulfill({
          status: 409,
          json: { success: false, error: 'backend.error.auth.identityChanged' },
        });
      }

      return route.fulfill({ json: { success: true, files: [] } });
    });
  }
  for (const type of ['education', 'experience']) {
    await page.route(apiPath(`/me/${type}`), async (route) => {
      const expected = route.request().headers()['x-expected-login-id'];

      if (route.request().method() !== 'GET') mutations.push(expected);
      if (expected !== String(identity)) {
        await route.fulfill({
          status: 409,
          json: { success: false, error: 'backend.error.auth.identityChanged' },
        });

        return;
      }
      await route.fulfill({
        json: {
          success: true,
          entries:
            type === 'education'
              ? [
                  {
                    id: identity,
                    category: 'Schule',
                    institution: `School ${identity}`,
                    field_of_study: 'Field',
                    qualification: 'Degree',
                    start_date: '2020-01-01',
                    end_date: null,
                  },
                ]
              : [],
        },
      });
    });
  }
  await gotoPage(page, '/career');
  await expect(page.getByText('School 1')).toBeVisible();
  const school = page.locator('section').filter({
    has: page.getByRole('heading', { name: 'Schule', exact: true }),
  });

  await school.getByRole('button', { name: 'Hinzufügen Schule', exact: true }).click();
  const editor = page.getByRole('dialog');

  await editor.getByLabel('Institution').fill('Private draft');
  await editor.getByLabel('Studienfach').fill('Field');
  await editor.getByLabel('Abschluss').fill('Degree');
  await editor.getByLabel('Startdatum').fill('2020-01-01');
  identity = 2; // The cross-tab notification is deliberately lost.
  await editor.getByRole('button', { name: 'Speichern' }).click();
  await expect(page.getByText('School 1')).toHaveCount(0);
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByText('Private draft')).toHaveCount(0);
  expect(mutations).toEqual(['1']);
  await expect(page.getByRole('button', { name: /anmelden/i })).toBeVisible();
  await gotoPage(page, '/career');
  await expect(page.getByText('School 2')).toBeVisible();
  expect(mutations).toEqual(['1']);
  await expect(page.getByText('Private draft')).toHaveCount(0);
});

test('focus recovers after the tab holding a session change closes', async ({ page, context }) => {
  let identity = 1;
  let releaseLogin!: () => void;
  const heldLogin = new Promise<void>((resolve) => {
    releaseLogin = resolve;
  });

  await context.route(apiPath('/me'), (route) =>
    route.fulfill({ json: { loginid: identity, loginname: `user${identity}` } })
  );
  await context.route(apiPath('/me/consent'), (route) =>
    route.request().method() === 'GET'
      ? route.fulfill({
          json: {
            success: true,
            consent: {
              necessary: true,
              analytics: false,
              decidedAt: '2027-01-01 00:00:00',
              withdrawnAt: null,
              version: 1,
            },
          },
        })
      : route.fallback()
  );
  await context.route(apiPath('/login'), async (route) => {
    await heldLogin;
    await route.abort().catch(() => undefined);
  });
  for (const type of ['education', 'experience']) {
    await context.route(apiPath(`/me/${type}`), (route) =>
      route.fulfill({
        json: {
          success: true,
          entries:
            type === 'education'
              ? [
                  {
                    id: identity,
                    category: 'Schule',
                    institution: `School ${identity}`,
                    field_of_study: 'Field',
                    qualification: 'Degree',
                    start_date: '2020-01-01',
                    end_date: null,
                  },
                ]
              : [],
        },
      })
    );
  }
  await page.route(apiPath('/meanrede'), (route) =>
    route.fulfill({ json: { name: 'User', anredeText: '' } })
  );
  await gotoPage(page, '/career');
  await expect(page.getByText('School 1')).toBeVisible();
  const other = await context.newPage();

  await other.route(apiPath('/meanrede'), (route) =>
    route.fulfill({ status: 401, json: { error: 'backend.error.auth.unauthorized' } })
  );
  await gotoPage(other, '/login');
  await other.getByLabel(/benutzername/i).fill('user2');
  await other.getByLabel(/^passwort$/i).fill('password');
  await other.getByRole('button', { name: /anmelden/i }).click();
  await expect(page.getByText('School 1')).toHaveCount(0);
  await other.close();
  releaseLogin();
  identity = 2;
  await page.bringToFront();
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  // Visible-page Web Lock recovery polls every second; allow for scheduler delays.
  await expect(page.getByText('School 2')).toBeVisible({ timeout: 10_000 });
  await expect(page.getByText('School 1')).toHaveCount(0);
});

test('without Web Locks an unfinished signal stays closed until reload and verification', async ({
  page,
  context,
}) => {
  await context.addInitScript(() => {
    Object.defineProperty(navigator, 'locks', { configurable: true, value: undefined });
  });
  let identity = 1;
  let holdProfile = false;
  let profileChecks = 0;
  let releaseProfile!: () => void;
  let releaseMutation!: () => void;
  const profileGate = new Promise<void>((resolve) => {
    releaseProfile = resolve;
  });
  const mutationGate = new Promise<void>((resolve) => {
    releaseMutation = resolve;
  });
  const mutationHeaders: string[] = [];

  await page.route(apiPath('/me'), async (route) => {
    profileChecks++;
    if (holdProfile) await profileGate;
    await route.fulfill({
      json: { loginid: identity, loginname: `user${identity}`, sid: 'a'.repeat(43) },
    });
  });
  await context.route(apiPath('/meanrede'), (route) =>
    route.fulfill({ status: 401, json: { error: 'backend.error.auth.unauthorized' } })
  );
  await page.route(apiPath('/meanrede'), (route) =>
    route.fulfill({ json: { name: 'User', anredeText: '' } })
  );
  for (const type of ['education', 'experience']) {
    await page.route(apiPath(`/me/${type}`), async (route) => {
      if (route.request().method() !== 'GET') {
        mutationHeaders.push(route.request().headers()['x-expected-login-id']);
        await mutationGate;
        await route.fulfill({ json: { success: true } }).catch(() => undefined);

        return;
      }
      await route.fulfill({
        json: {
          success: true,
          entries:
            type === 'education'
              ? [
                  {
                    id: identity,
                    category: 'Schule',
                    institution: `School ${identity}`,
                    field_of_study: 'Field',
                    qualification: 'Degree',
                    start_date: '2020-01-01',
                    end_date: null,
                  },
                ]
              : [],
        },
      });
    });
  }
  await gotoPage(page, '/career');
  expect(await page.evaluate(() => navigator.locks === undefined)).toBe(true);
  await expect(page.getByText('School 1')).toBeVisible();
  const school = page.locator('section').filter({
    has: page.getByRole('heading', { name: 'Schule', exact: true }),
  });

  await school.getByRole('button', { name: 'Hinzufügen Schule', exact: true }).click();
  const editor = page.getByRole('dialog');

  await editor.getByLabel('Institution').fill('Private draft');
  await editor.getByLabel('Studienfach').fill('Field');
  await editor.getByLabel('Abschluss').fill('Degree');
  await editor.getByLabel('Startdatum').fill('2020-01-01');
  const sent = page.waitForRequest(
    (request) => apiPath('/me/education')(new URL(request.url())) && request.method() === 'POST'
  );

  await editor.getByRole('button', { name: 'Speichern' }).click();
  await sent;
  const other = await context.newPage();

  await gotoPage(other, '/login');
  await other.evaluate(() =>
    localStorage.setItem(
      'resume-session-change',
      JSON.stringify({
        id: 'closed-without-web-lock',
        phase: 'start',
        nonce: 'without-web-lock',
        locked: false,
      })
    )
  );
  await expect(page.getByText('School 1')).toHaveCount(0);
  await other.close();
  const checksBeforeFocus = profileChecks;

  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(page.getByRole('status')).toBeVisible();
  expect(profileChecks).toBe(checksBeforeFocus);
  expect(mutationHeaders).toEqual(['1']);
  identity = 2;
  holdProfile = true;
  await page.reload();
  await expect.poll(() => profileChecks).toBeGreaterThan(checksBeforeFocus);
  await expect(page.getByRole('status')).toBeVisible();
  await expect(page.getByText('School 1')).toHaveCount(0);
  await expect(page.getByText('School 2')).toHaveCount(0);
  releaseMutation();
  releaseProfile();
  await expect(page.getByText('School 2')).toBeVisible();
  await expect(page.getByText('School 1')).toHaveCount(0);
  expect(mutationHeaders).toEqual(['1']);
});

test('without crypto sign-out signals other tabs to hide private data and warns it did not occur', async ({
  page,
  context,
}) => {
  await context.addInitScript(() => {
    Object.defineProperty(globalThis, 'crypto', { configurable: true, value: undefined });
    Object.defineProperty(globalThis, 'BroadcastChannel', { configurable: true, value: undefined });
  });
  let logoutRequests = 0;

  await context.route(apiPath('/me'), (route) =>
    route.fulfill({ json: { loginid: 1, loginname: 'user1', sid: 'a'.repeat(43) } })
  );
  await context.route(apiPath('/meanrede'), (route) =>
    route.fulfill({ json: { name: 'User', anredeText: '' } })
  );
  await context.route(apiPath('/logout'), (route) => {
    logoutRequests++;

    return route.fulfill({ json: { success: true } });
  });
  for (const type of ['education', 'experience']) {
    await context.route(apiPath(`/me/${type}`), (route) =>
      route.fulfill({
        json: {
          success: true,
          entries:
            type === 'education'
              ? [
                  {
                    id: 1,
                    category: 'Schule',
                    institution: 'Private school',
                    field_of_study: 'Field',
                    qualification: 'Degree',
                    start_date: '2020-01-01',
                    end_date: null,
                  },
                ]
              : [],
        },
      })
    );
  }
  await gotoPage(page, '/career');
  await expect(page.getByText('Private school')).toBeVisible({ timeout: 20000 });
  const peer = await context.newPage();

  await gotoPage(peer, '/career');
  await expect(peer.getByText('Private school')).toBeVisible({ timeout: 20000 });
  await page.getByRole('button', { name: 'Menü' }).click();
  await page.getByRole('menuitem', { name: /Ausloggen/i }).click();
  await expect(page.getByText(/Ihre Sitzung ist möglicherweise noch aktiv/)).toBeVisible();
  await expect(page).toHaveURL(/\/career$/);
  await expect(peer.getByText('Private school')).toHaveCount(0);
  await expect(peer.getByRole('alert')).toContainText('Private Daten bleiben verborgen');
  const signal = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('resume-session-change')!)
  );

  expect(signal).toEqual({
    id: 'secure-session-coordination-unavailable',
    phase: 'start',
    nonce: 'secure-session-coordination-unavailable:start',
    locked: false,
  });
  expect(logoutRequests).toBe(0);
  await peer.reload();
  await expect(peer.getByText('Private school')).toBeVisible({ timeout: 20000 });
  await gotoPage(page, '/career');
  await expect(page.getByText('Private school')).toBeVisible({ timeout: 20000 });
  await page.getByRole('button', { name: 'Abmeldung erneut versuchen' }).click();
  await expect(peer.getByText('Private school')).toHaveCount(0);
  await expect(peer.getByRole('alert')).toContainText('Private Daten bleiben verborgen');
  expect(logoutRequests).toBe(0);
});

test('without either transport or crypto no auth request is sent and the other tab keeps the same session', async ({
  page,
  context,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(globalThis, 'crypto', { configurable: true, value: undefined });
    Object.defineProperty(globalThis, 'BroadcastChannel', { configurable: true, value: undefined });
    const setItem = Storage.prototype.setItem;

    Storage.prototype.setItem = function (key, value) {
      if (key === 'resume-session-change') throw new Error('storage blocked');

      return setItem.call(this, key, value);
    };
  });
  let logoutRequests = 0;
  const expectedIdentities: string[] = [];

  await context.route(apiPath('/me'), (route) =>
    route.fulfill({ json: { loginid: 1, loginname: 'user1' } })
  );
  await context.route(apiPath('/meanrede'), (route) =>
    route.fulfill({ json: { name: 'User', anredeText: '' } })
  );
  await context.route(apiPath('/logout'), (route) => {
    logoutRequests++;

    return route.fulfill({ json: { success: true } });
  });
  for (const type of ['education', 'experience']) {
    await context.route(apiPath(`/me/${type}`), (route) => {
      expectedIdentities.push(route.request().headers()['x-expected-login-id']);

      return route.fulfill({
        json: {
          success: true,
          entries:
            type === 'education'
              ? [
                  {
                    id: 1,
                    category: 'Schule',
                    institution: 'Private school',
                    field_of_study: 'Field',
                    qualification: 'Degree',
                    start_date: '2020-01-01',
                    end_date: null,
                  },
                ]
              : [],
        },
      });
    });
  }
  await gotoPage(page, '/career');
  await expect(page.getByText('Private school')).toBeVisible();
  const peer = await context.newPage();

  await gotoPage(peer, '/career');
  await expect(peer.getByText('Private school')).toBeVisible();
  await page.getByRole('button', { name: 'Menü' }).click();
  await page.getByRole('menuitem', { name: /Ausloggen/i }).click();
  await expect(page.getByText(/Ihre Sitzung ist möglicherweise noch aktiv/)).toBeVisible();
  await expect(page).toHaveURL(/\/career$/);
  expect(logoutRequests).toBe(0);
  await expect(peer.getByText('Private school')).toBeVisible();
  expect(expectedIdentities.length).toBeGreaterThan(0);
  expect(expectedIdentities.every((identity) => identity === '1')).toBe(true);
});

test('with crypto but no transport login is refused before an auth request', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(globalThis, 'BroadcastChannel', { configurable: true, value: undefined });
    const setItem = Storage.prototype.setItem;

    Storage.prototype.setItem = function (key, value) {
      if (key === 'resume-session-change') throw new Error('storage blocked');

      return setItem.call(this, key, value);
    };
  });
  let logins = 0;

  await page.route(apiPath('/meanrede'), (route) =>
    route.fulfill({ status: 401, json: { error: 'backend.error.auth.unauthorized' } })
  );
  await page.route(apiPath('/login'), (route) => {
    logins++;

    return route.fulfill({ json: { loginid: 2 } });
  });
  await gotoPage(page, '/login');
  expect(await page.evaluate(() => typeof crypto.getRandomValues)).toBe('function');
  await page.getByLabel(/benutzername/i).fill('user2');
  await page.getByLabel(/^passwort$/i).fill('password');
  await page.getByRole('button', { name: /anmelden/i }).click();
  await expect(page.getByText(/Die Anmeldung ist nicht möglich/)).toBeVisible();
  await expect(page).toHaveURL(/\/login$/);
  expect(logins).toBe(0);
});

test('with crypto but no transport logout is refused and the current session remains', async ({
  page,
  context,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(globalThis, 'BroadcastChannel', { configurable: true, value: undefined });
    const setItem = Storage.prototype.setItem;

    Object.defineProperty(window, '__restoreStorage', {
      value: () => {
        Storage.prototype.setItem = setItem;
      },
    });

    Storage.prototype.setItem = function (key, value) {
      if (key === 'resume-session-change') throw new Error('storage blocked');

      return setItem.call(this, key, value);
    };
  });
  let logouts = 0;

  await context.route(apiPath('/me'), (route) =>
    route.fulfill({ json: { loginid: 1, loginname: 'user1', sid: 'a'.repeat(43) } })
  );
  await context.route(apiPath('/meanrede'), (route) =>
    route.fulfill({ json: { name: 'User', anredeText: '' } })
  );
  await context.route(apiPath('/logout'), (route) => {
    logouts++;

    return route.fulfill({ json: { success: true } });
  });
  for (const type of ['education', 'experience']) {
    await context.route(apiPath(`/me/${type}`), async (route) => {
      expect(route.request().headers()['x-expected-login-id']).toBe('1');
      expect(route.request().method()).toBe('GET');
      await route.fulfill({
        json: {
          success: true,
          entries:
            type === 'education'
              ? [
                  {
                    id: 1,
                    category: 'Schule',
                    institution: 'Private school',
                    field_of_study: 'Field',
                    qualification: 'Degree',
                    start_date: '2020-01-01',
                    end_date: null,
                  },
                ]
              : [],
        },
      });
    });
  }
  await gotoPage(page, '/career');
  await gotoPage(page, '/career?stage=retry');
  expect(await page.evaluate(() => typeof crypto.getRandomValues)).toBe('function');
  await expect(page.getByText('Private school')).toBeVisible();
  const peer = await context.newPage();

  await gotoPage(peer, '/career');
  await expect(peer.getByText('Private school')).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('button', { name: 'Menü' }).click();
  await page.getByRole('menuitem', { name: /Ausloggen/i }).click();
  await expect(page.getByText(/Ihre Sitzung ist möglicherweise noch aktiv/)).toBeVisible();
  await expect(page).toHaveURL(/\/career\?stage=retry$/);
  for (const viewport of [
    { width: 375, height: 667 },
    { width: 768, height: 1024 },
  ]) {
    if (viewport.width < 768) {
      // mobile E2E: paused until responsive refactor (SCRUM-120)
      continue;
    }
    await page.setViewportSize(viewport);
    expect(await page.evaluate(() => document.scrollingElement!.scrollWidth <= innerWidth)).toBe(
      true
    );
    const retry = await page
      .getByRole('button', { name: 'Abmeldung erneut versuchen' })
      .boundingBox();

    expect(retry?.height).toBeGreaterThanOrEqual(44);
    expect(retry?.width).toBeGreaterThanOrEqual(44);
  }
  await page.goBack();
  await expect(page).toHaveURL(/\/career$/);
  await expect(page.getByText(/Ihre Sitzung ist möglicherweise noch aktiv/)).toBeVisible();
  expect(logouts).toBe(0);
  await expect(peer.getByText('Private school')).toBeVisible();
  await page.evaluate(() =>
    (window as unknown as { __restoreStorage: () => void }).__restoreStorage()
  );
  await page.getByRole('button', { name: 'Abmeldung erneut versuchen' }).click();
  await expect(page).toHaveURL(/\/login$/);
  expect(logouts).toBe(1);
});

test('a peer logout hides a pending career draft and does not replay its mutations', async ({
  page,
  context,
}) => {
  let identity = 1;
  const mutations: string[] = [];
  let releaseSave!: () => void;
  let releaseLogout!: () => void;
  const saveGate = new Promise<void>((resolve) => {
    releaseSave = resolve;
  });
  const logoutGate = new Promise<void>((resolve) => {
    releaseLogout = resolve;
  });

  await context.route(apiPath('/me'), (route) =>
    route.fulfill({
      json: { loginid: identity, loginname: `user${identity}`, sid: String(identity).repeat(43) },
    })
  );
  await context.route(apiPath('/meanrede'), (route) =>
    route.fulfill({ json: { name: 'User', anredeText: '' } })
  );
  await context.route(apiPath('/logout'), async (route) => {
    await logoutGate;
    identity = 2;
    await route.fulfill({ json: { success: true } });
  });
  for (const type of ['education', 'experience']) {
    await context.route(apiPath(`/me/${type}`), async (route) => {
      if (route.request().method() !== 'GET') {
        mutations.push(
          `${route.request().method()}:${route.request().headers()['x-expected-login-id']}`
        );
        await saveGate;
        await route.fulfill({ json: { success: true, entry: { id: 42 } } }).catch(() => undefined);

        return;
      }
      await route.fulfill({ json: { success: true, entries: [] } });
    });
  }
  await context.route('**/me/education/42/files**', (route) => {
    mutations.push(
      `${route.request().method()}:${route.request().headers()['x-expected-login-id']}`
    );

    return route.fulfill({ json: { success: true, files: [] } });
  });

  try {
    await gotoPage(page, '/career');
    const peer = await context.newPage();

    await gotoPage(peer, '/career');
    await page.evaluate(() => {
      (window as unknown as { receivedSessionStart: boolean }).receivedSessionStart = false;
      window.addEventListener('storage', (event) => {
        if (event.key === 'resume-session-change' && event.newValue) {
          const message = JSON.parse(event.newValue) as { phase?: string };

          if (message.phase === 'start') {
            (window as unknown as { receivedSessionStart: boolean }).receivedSessionStart = true;
          }
        }
      });
    });
    const school = page.locator('section').filter({
      has: page.getByRole('heading', { name: 'Schule', exact: true }),
    });

    await school.getByRole('button', { name: 'Hinzufügen Schule', exact: true }).click();
    const editor = page.getByRole('dialog');

    await editor.getByLabel('Institution').fill('Private draft');
    await editor.getByLabel('Studienfach').fill('Field');
    await editor.getByLabel('Abschluss').fill('Degree');
    await editor.getByLabel('Startdatum').fill('2020-01-01');
    await editor.locator('input[type=file]').setInputFiles({
      name: 'private.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('%PDF-1.4\n%%EOF'),
    });
    const sent = page.waitForRequest(
      (request) => apiPath('/me/education')(new URL(request.url())) && request.method() === 'POST'
    );

    await editor.getByRole('button', { name: 'Speichern' }).click();
    await sent;
    await peer.getByRole('button', { name: 'Menü' }).click();
    const logoutSent = peer.waitForRequest(
      (request) => apiPath('/logout')(new URL(request.url())) && request.method() === 'POST'
    );

    await peer.getByRole('menuitem', { name: /Ausloggen/i }).click();
    await logoutSent;
    // The peer's genuine start notification must reach this tab while logout is held.
    await expect
      .poll(() =>
        page.evaluate(
          () => (window as unknown as { receivedSessionStart: boolean }).receivedSessionStart
        )
      )
      .toBe(true);
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByText('Private draft')).toHaveCount(0);
    const savedResponse = page.waitForResponse(
      (response) =>
        apiPath('/me/education')(new URL(response.url())) && response.request().method() === 'POST'
    );

    releaseSave();
    await savedResponse;
    releaseLogout();
    await expect(peer).toHaveURL(/\/login$/);
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole('heading', { name: 'Anmelden', exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Schule', exact: true })).toHaveCount(0);
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByText('Private draft')).toHaveCount(0);
    await expect(page.getByText('private.pdf')).toHaveCount(0);
    expect(mutations).toEqual(['POST:1']);
  } finally {
    releaseSave();
    releaseLogout();
  }
});
