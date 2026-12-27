import { test, expect } from '@playwright/test';
import { apiPath, DEV_ORIGIN, gotoPage } from './support';

const user = { loginid: 1, loginname: 'demo', name: 'Demo', email: 'demo@example.com' };
const unauthorized = { status: 401, json: { error: 'backend.error.auth.unauthorized' } };

for (const viewport of [
  { width: 320, height: 667 },
  { width: 375, height: 667 },
  { width: 768, height: 1024 },
  { width: 1024, height: 768 },
]) {
  for (const path of [
    '/profile',
    '/PROFILE',
    '/resumes',
    '/resumes/',
    '/resume/123',
    '/changeaccess',
  ]) {
    test(`expired session: ${path} redirects once at ${viewport.width}px`, async ({ page }) => {
      test.skip(viewport.width < 768, 'mobile E2E: paused until responsive refactor (SCRUM-120)');
      let profileRequests = 0;

      await page.route(apiPath('/me'), (route) => {
        profileRequests += 1;

        return route.fulfill(unauthorized);
      });
      // Even an inconsistent successful login probe must not redirect back.
      await page.route(apiPath('/meanrede'), (route) =>
        route.fulfill({ json: { name: 'Demo', anredeText: '' } })
      );
      // Only the profile check should cause this redirect, not a competing 401.
      await page.route(apiPath('/me/consent'), (route) =>
        route.fulfill({ json: { success: true, consent: null } })
      );
      await page.setViewportSize(viewport);
      const navigations: string[] = [];

      page.on('framenavigated', (frame) => {
        if (frame !== page.mainFrame()) return;
        const pathname = new URL(frame.url()).pathname;

        // StrictMode can issue the same replacement twice; only transitions matter.
        if (navigations[navigations.length - 1] !== pathname) navigations.push(pathname);
      });
      // The SPA can replace the URL before the document's load event.
      // Assertions below still require the application and login screen to render.
      const profileResponse = page.waitForResponse(
        (response) => apiPath('/me')(new URL(response.url())) && response.status() === 401
      );
      const response = await gotoPage(page, path, 'commit');

      expect(response?.ok()).toBe(true);
      expect((await profileResponse).status()).toBe(401);
      expect(profileRequests).toBeGreaterThan(0);
      await expect(page).toHaveURL(/\/login$/);
      await expect(page.getByLabel(/benutzername|loginname/i)).toBeVisible();
      await expect(page.getByRole('alert')).toContainText('Ihre Sitzung ist abgelaufen');
      await expect(page.locator('#oldPassword')).toHaveCount(0);
      await expect(page.getByRole('main').getByRole('status')).toHaveCount(0);
      expect(await page.evaluate(() => document.scrollingElement!.scrollWidth <= innerWidth)).toBe(
        true
      );
      expect(navigations).toEqual([path, '/login']);
    });
  }
}

test('a rejected protected action redirects, and a fresh login works', async ({ page }) => {
  let expired = false;

  await page.route(apiPath('/me'), (route) =>
    route.fulfill(expired ? unauthorized : { json: user })
  );
  await page.route(apiPath('/meanrede'), (route) =>
    route.fulfill(expired ? unauthorized : { json: { name: 'Demo', anredeText: '' } })
  );
  await page.route(apiPath('/me/consent'), (route) =>
    route.fulfill({ json: { success: true, consent: null } })
  );
  await page.route(apiPath('/changeAccessData'), (route) => {
    expired = true;

    return route.fulfill(unauthorized);
  });
  await page.route(apiPath('/login'), (route) => {
    expired = false;

    return route.fulfill({ json: { success: true } });
  });
  await page.route(apiPath('/getResumesWithUsers'), (route) => route.fulfill({ json: [] }));
  await page.route(apiPath('/getStates'), (route) => route.fulfill({ json: [] }));
  await gotoPage(page, '/changeaccess');
  await page.getByLabel(/^Benutzername/i).fill('demo');
  await page.getByLabel(/^E-?Mail/i).fill('demo@example.com');
  await page.locator('#oldPassword').fill('secret');
  await page.getByRole('button', { name: /^Speichern$/i }).click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole('alert')).toContainText('Ihre Sitzung ist abgelaufen');
  await expect(page.locator('#oldPassword')).toHaveCount(0);
  await page.getByLabel(/benutzername|loginname/i).fill('demo');
  await page.getByLabel(/^passwort$/i).fill('secret');
  await page.getByRole('button', { name: /^anmelden$/i }).click();
  await expect(page).toHaveURL(/\/resumes$/);
  await expect(page.getByRole('heading', { name: /bewerbungen/i })).toBeVisible();
});

test('public routes and registration remain available without a session', async ({ page }) => {
  await page.route(apiPath('/me'), (route) => route.fulfill(unauthorized));
  await page.route(apiPath('/meanrede'), (route) => route.fulfill(unauthorized));
  await page.route(apiPath('/me/consent'), (route) => route.fulfill(unauthorized));
  await page.route(apiPath('/getAnrede'), (route) => route.fulfill({ json: [] }));
  await page.route(apiPath('/validate-token'), (route) => route.fulfill(unauthorized));

  for (const path of [
    '/login',
    '/restore',
    '/reset-password?token=invalid',
    '/privacy',
    '/impressum',
    '/profile?isNew=true',
  ]) {
    await gotoPage(page, path);
    await expect(page).toHaveURL(`${DEV_ORIGIN}${path}`);
    await expect(page.getByText('Ihre Sitzung ist abgelaufen', { exact: false })).toHaveCount(0);
  }
});

test('a temporary server error offers retry without treating it as session loss', async ({
  page,
}) => {
  let available = false;

  await page.route(apiPath('/meanrede'), (route) =>
    route.fulfill({ json: { name: 'Demo', anredeText: '' } })
  );
  await page.route(apiPath('/me/consent'), (route) =>
    route.fulfill({ json: { success: true, consent: null } })
  );
  await page.route(apiPath('/me'), (route) =>
    route.fulfill(available ? { json: user } : { status: 503, json: {} })
  );
  await page.route(apiPath('/getResumesWithUsers'), (route) => route.fulfill({ json: [] }));
  await page.route(apiPath('/getStates'), (route) => route.fulfill({ json: [] }));
  await gotoPage(page, '/resumes');
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page).toHaveURL(/\/resumes$/);
  available = true;
  await page.getByRole('button', { name: /erneut|wiederholen/i }).click();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: /bewerbungen/i })).toBeVisible();
});
