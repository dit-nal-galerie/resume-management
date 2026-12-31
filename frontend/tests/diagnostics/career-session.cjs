// Standalone mock-network browser regression; no backend, database or E2E runner.
/* global require, __dirname, fetch, setTimeout, document, window, URL, localStorage, Event, Buffer, console, process */
/* eslint-disable @typescript-eslint/no-require-imports -- This standalone diagnostic runs as CommonJS. */
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const path = require('node:path');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '../..');
const web = 'http://127.0.0.1:49218';
const api = 'http://127.0.0.1:49219';
const sid = 'a'.repeat(43);
const entry = {
  id: 7,
  category: 'Schule',
  institution: 'Test school',
  field_of_study: 'Math',
  qualification: 'Degree',
  start_date: '2020-01-01',
  end_date: null,
};

async function ready(server) {
  for (let i = 0; i < 100; i++) {
    if (server.exitCode !== null) throw new Error(`Vite exited: ${server.exitCode}`);
    try {
      if ((await fetch(web)).ok) return;
    } catch {
      // Wait for this isolated server only.
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error('Vite did not start');
}

async function overflow(page, where) {
  const widths = await page.evaluate(() => ({
    page: document.scrollingElement.scrollWidth,
    viewport: window.innerWidth,
  }));

  assert.ok(widths.page <= widths.viewport, `${where}: ${JSON.stringify(widths)}`);
}

async function scenario(browser, lang, width, unauthorized, createMode = '') {
  const t = require(`../../src/utils/i18n/locales/${lang}/translation.json`);
  const context = await browser.newContext({
    locale: lang === 'de' ? 'de-DE' : 'en-US',
    viewport: { width, height: width === 375 ? 667 : 1024 },
  });
  const page = await context.newPage();
  const writes = [];
  const requests = [];
  const errors = [];

  page.on('pageerror', (error) => errors.push(error.message));
  // No request may escape to a real API or third party, even on configuration errors.
  await page.route('**/*', (route) =>
    new URL(route.request().url()).origin === web ? route.continue() : route.abort()
  );
  await page.addInitScript((language) => {
    localStorage.setItem('i18nextLng', language);
    localStorage.setItem(
      'consent.v1',
      JSON.stringify({ necessary: true, analytics: false, ts: Date.now(), version: 1 })
    );
  }, lang);
  await page.route(`${api}/**`, async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const headers = {
      'Access-Control-Allow-Origin': web,
      'Access-Control-Allow-Credentials': 'true',
      'Access-Control-Allow-Headers': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS',
    };

    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    const method = request.method();

    requests.push(`${method} ${url.pathname}`);
    if (method === 'PUT' || method === 'POST' || method === 'DELETE') {
      writes.push({ path: url.pathname, method, headers: request.headers() });
    }
    let json = {};
    let status = 200;

    if (url.pathname === '/me') json = { loginid: 5, sid };
    else if (url.pathname === '/meanrede') json = { name: 'Demo', anredeText: '' };
    else if (url.pathname === '/me/education' && method === 'GET')
      json = { success: true, entries: [entry] };
    else if (url.pathname === '/me/education' && method === 'POST') {
      status = 201;
      json = { success: true, entry };
    } else if (url.pathname === '/me/experience') json = { success: true, entries: [] };
    else if (url.pathname === '/me/education/7' && method === 'PUT') {
      if (unauthorized) {
        status = unauthorized === '401' ? 401 : 409;
        const key =
          unauthorized === 'identity'
            ? 'backend.error.auth.identityChanged'
            : unauthorized === 'sid'
              ? 'backend.error.conflict.sessionChanged'
              : unauthorized === 'conflict'
                ? 'backend.error.conflict.careerFileChanged'
                : 'api.error.token_required';

        json = { success: false, error: key };
      } else json = { entry };
    } else if (url.pathname === '/me/education/7/files' && method === 'POST') {
      if (createMode === 'network') return route.abort('failed');
      if (createMode === 'reject') {
        return route.fulfill({
          status: 413,
          headers,
          json: { success: false, error: 'backend.error.validation.quotaExceeded' },
        });
      }
      if (createMode === 'malformed') return route.fulfill({ status: 201, headers, body: '{}' });
      status = 201;
      json = {
        success: true,
        file: {
          id: 9,
          name: 'chosen.png',
          mime: 'image/png',
          size: 8,
          revision: 1,
          displayOrder: 0,
        },
      };
    } else if (url.pathname === '/me/education/7/files') json = { files: [] };
    await route.fulfill({ status, headers, json });
  });

  try {
    await page.goto(`${web}/career`, { waitUntil: 'commit' });
    await page.addStyleTag({ content: '.tsqd-parent-container { display: none !important }' });
    await page
      .getByRole('button', {
        name: createMode
          ? `${t.career.add} ${t.career.categories.Schule}`
          : `${t.career.edit} Test school`,
      })
      .click();
    const dialog = page.getByRole('dialog');

    await dialog.locator('input[type=file]').waitFor();
    await page.waitForLoadState('networkidle');
    await dialog.locator('#Schule-institution').fill('Unsaved school');
    if (createMode) {
      await dialog.locator('#Schule-field_of_study').fill('Math');
      await dialog.locator('#Schule-qualification').fill('Degree');
      await dialog.locator('#Schule-start_date').fill('2020-01-01');
    }
    await dialog.evaluate((element) => (window.__careerDialog = element));
    const before = requests.length;
    const initialChecks = requests.filter((request) => request === 'GET /me').length;

    await overflow(page, `${lang} ${width} editor`);
    const chooser = page.waitForEvent('filechooser');

    await dialog.getByRole('button', { name: t.fileUpload.add }).click();
    // Playwright intercepts the chooser; this focus is synthetic, not an OS event.
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await (
      await chooser
    ).setFiles({
      name: 'chosen.png',
      mimeType: 'image/png',
      buffer: Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l3sAAAAASUVORK5CYII=',
        'base64'
      ),
    });
    await dialog.getByText('chosen.png').waitFor();
    await dialog.getByAltText(t.fileUpload.preview).waitFor();
    const cancelChooser = page.waitForEvent('filechooser');

    await dialog.getByRole('button', { name: t.fileUpload.add }).click();
    await (await cancelChooser).setFiles([]);
    await dialog
      .locator('input[type=file]')
      .evaluate((input) => input.dispatchEvent(new Event('cancel')));
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    assert.equal(requests.length, before, `picker must not request API: ${requests.slice(before)}`);
    assert.equal(writes.length, 0, 'selection must not write');
    assert.equal(await dialog.locator('#Schule-institution').inputValue(), 'Unsaved school');
    assert.equal(await dialog.evaluate((element) => element === window.__careerDialog), true);
    await dialog.getByText('chosen.png').waitFor();
    await dialog.getByAltText(t.fileUpload.preview).waitFor();
    await overflow(page, `${lang} ${width} selected file`);
    await dialog.getByRole('button', { name: t.career.save, exact: true }).click();
    if (createMode && createMode !== 'success') {
      const outcome = createMode === 'reject' ? 'rejected' : 'unknown';

      await dialog.getByText(t.careerDraft[outcome]).waitFor();
      await dialog
        .getByText(t.careerDraft.unconfirmedStep.replace('{{step}}', t.careerDraft.steps.upload))
        .waitFor();
      if (createMode === 'reject') await dialog.getByText(t.careerFiles.quotaExceeded).waitFor();
      await dialog.getByText(t.careerDraft.operations.create).waitFor();
      await dialog.getByText(t.careerDraft.entryId.replace('{{id}}', '7')).waitFor();
      assert.equal(writes.length, 2, 'create and one upload attempt');
      assert.equal(
        await dialog.getByRole('button', { name: t.career.save, exact: true }).isDisabled(),
        outcome === 'unknown'
      );
    } else if (unauthorized === 'conflict') {
      await dialog.getByText(t.careerDraft.conflict).waitFor();
      assert.equal(new URL(page.url()).pathname, '/career');
      assert.equal(writes.length, 1, 'data conflict must stop subsequent writes');
      assert.equal(requests.filter((request) => request === 'GET /me').length, initialChecks);
    } else if (unauthorized) {
      await page.waitForURL('**/login');
      await page.getByRole('alert').getByText(t.login.sessionExpired).waitFor();
      assert.equal(await page.getByText('chosen.png').count(), 0);
      assert.equal(writes.length, 1, '401 must stop subsequent writes');
      await overflow(page, `${lang} ${width} login`);
    } else {
      await dialog.waitFor({ state: 'detached' });
      assert.equal(writes.length, 2, 'save must update entry and upload file');
      assert.equal(writes[1].path, '/me/education/7/files');
      assert.equal(writes[1].method, 'POST');
    }
    assert.equal(writes[0].path, createMode ? '/me/education' : '/me/education/7');
    assert.equal(writes[0].method, createMode ? 'POST' : 'PUT');
    for (const write of writes) {
      assert.equal(write.headers['x-expected-login-id'], '5');
      assert.equal(write.headers['x-expected-session-id'], sid);
    }
    assert.deepEqual(errors, []);
    console.log(`${lang} ${width}: ${createMode || unauthorized || 'save/upload'} OK`);
  } finally {
    await context.close();
  }
}

async function main() {
  const server = spawn(
    process.execPath,
    [
      path.join(path.dirname(require.resolve('vite/package.json')), 'bin/vite.js'),
      '--host',
      '127.0.0.1',
      '--port',
      '49218',
      '--strictPort',
    ],
    {
      cwd: root,
      env: { ...process.env, VITE_API_URL_PHP: api },
      stdio: 'ignore',
    }
  );
  let browser;

  try {
    await ready(server);
    browser = await chromium.launch({ headless: true });
    if (!process.env.CAREER_DIAGNOSTIC_CREATE_ONLY) {
      for (const lang of ['de', 'en']) {
        for (const width of [375, 768]) {
          await scenario(browser, lang, width, '401');
          await scenario(browser, lang, width, '');
        }
        await scenario(browser, lang, 375, 'identity');
        await scenario(browser, lang, 375, 'sid');
        await scenario(browser, lang, 375, 'conflict');
      }
    }
    for (const mode of ['success', 'reject', 'network', 'malformed']) {
      await scenario(browser, 'de', 375, '', mode);
    }
  } finally {
    if (browser) await browser.close();
    server.kill();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
