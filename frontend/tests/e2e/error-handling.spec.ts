import { test, expect } from '@playwright/test';
import { apiPath, gotoPage } from './support';

test.describe('Error Handling (S-06)', () => {
  test.beforeEach(async ({ page }) => {
    // Alle API-Aufrufe mocken – das Backend läuft im E2E nicht.
    await page.route(apiPath('/meanrede'), (route) =>
      route.fulfill({
        status: 401,
        body: JSON.stringify({ success: false, error: 'backend.error.auth.unauthorized' }),
      })
    );
    await page.route(apiPath('/me'), (route) =>
      route.fulfill({
        status: 401,
        body: JSON.stringify({ success: false, error: 'backend.error.auth.unauthorized' }),
      })
    );
    await page.route(apiPath('/me/consent'), (route) =>
      route.fulfill({
        status: 401,
        body: JSON.stringify({ success: false, error: 'backend.error.auth.unauthorized' }),
      })
    );

    // Login antwortet mit dem Backend-i18n-Key (S-06: keine Rohtexte).
    await page.route(apiPath('/login'), (route) =>
      route.fulfill({
        status: 401,
        body: JSON.stringify({ success: false, error: 'backend.error.auth.wrongPassword' }),
      })
    );
  });

  test('falsches Passwort zeigt den deutschen i18n-Key', async ({ page }) => {
    await gotoPage(page, '/login');
    await page.getByLabel(/benutzername|loginname/i).fill('demo');
    await page.getByLabel(/^passwort$/i).fill('falsch');
    await page.getByRole('button', { name: /anmelden/i }).click();

    // apiRequest liest den Key aus dem Body, Login.tsx übersetzt ihn per t():
    // backend.error.auth.wrongPassword → „Falsches Passwort“ (de).
    await expect(page.getByText('Falsches Passwort').first()).toBeVisible();
  });
});
