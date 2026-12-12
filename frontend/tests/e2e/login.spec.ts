import { test, expect } from '@playwright/test';
import { apiPath, gotoPage } from './support';

test.describe('Login', () => {
  test.beforeEach(async ({ page }) => {
    // Nicht eingeloggt: /meanrede schlägt fehl -> kein automatischer Redirect
    await page.route(apiPath('/meanrede'), (route) =>
      route.fulfill({ status: 401, body: JSON.stringify({ error: 'unauthorized' }) })
    );

    await page.route(apiPath('/login'), async (route) => {
      const body = await route.request().postDataJSON();

      if (body?.loginname === 'demo' && body?.password === 'demo') {
        return route.fulfill({
          status: 200,
          body: JSON.stringify({ success: true, token: 'jwt-demo' }),
        });
      }

      return route.fulfill({
        status: 401,
        body: JSON.stringify({ success: false, error: 'login.invalidCredentials' }),
      });
    });

    // Nach erfolgreichem Login lädt login() das Profil über /me nach:
    await page.route(apiPath('/me'), (route) =>
      route.fulfill({
        status: 200,
        body: JSON.stringify({
          loginname: 'demo',
          name: 'Demo User',
          email: 'demo@example.com',
        }),
      })
    );
  });

  test('erfolgreich -> Resumeliste', async ({ page }) => {
    await gotoPage(page, '/');
    await page.getByLabel(/benutzername|loginname/i).fill('demo');
    const password = page.getByLabel(/^passwort$/i);

    await password.fill('demo');
    await password.press('Enter');

    await expect(page).toHaveURL(/resumes/);
    await expect(page.getByRole('heading', { name: /bewerbungen/i })).toBeVisible();
  });

  test('Login passt ohne unnötiges Scrollen in den verfügbaren Bereich', async ({ page }) => {
    await page.setViewportSize({ width: 1000, height: 700 });
    await gotoPage(page, '/login');
    await expect(page.getByLabel(/benutzername|loginname/i)).toBeVisible();
    await expect(page.getByRole('button', { name: /anmelden/i })).toBeVisible();
    expect(
      await page.locator('main').evaluate((main) => main.scrollHeight <= main.clientHeight)
    ).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
      true
    );
  });

  test('Login bleibt bei geringer Höhe scrollbar', async ({ page }) => {
    await page.setViewportSize({ width: 1000, height: 350 });
    await gotoPage(page, '/login');
    const main = page.locator('main');
    const forgotPassword = page.getByRole('button', { name: /passwort vergessen/i });

    expect(await main.evaluate((element) => element.scrollHeight > element.clientHeight)).toBe(true);
    await forgotPassword.scrollIntoViewIfNeeded();
    await expect(forgotPassword).toBeVisible();
  });

  test('Fehlerhafte Daten zeigen Fehlermeldung', async ({ page }) => {
    await gotoPage(page, '/login');
    await page.getByLabel(/benutzername|loginname/i).fill('demo');
    await page.getByLabel(/^passwort$/i).fill('x');
    await page.getByRole('button', { name: /anmelden/i }).click();

    const fieldError = page.getByText('Überprüfen Sie den Benutzernamen', { exact: true });

    await expect(fieldError).toBeVisible();
    await expect(fieldError).toHaveCSS('color', 'rgb(220, 38, 38)');
  });

  test('Pflichtfelder zeigen zugängliche Fehlermeldungen ohne Überlauf', async ({ page }) => {
    for (const viewport of [
      { width: 375, height: 667 },
      { width: 768, height: 1024 },
    ]) {
      await page.setViewportSize(viewport);
      await gotoPage(page, '/login');
      await page.getByRole('button', { name: /anmelden/i }).click();
      const username = page.getByLabel(/benutzername|loginname/i);
      const password = page.getByLabel(/^passwort$/i);

      await expect(username).toHaveAttribute('aria-invalid', 'true');
      await expect(password).toHaveAttribute('aria-invalid', 'true');
      const errorId = await username.getAttribute('aria-describedby');

      expect(errorId).toBeTruthy();
      await expect(page.locator(`[id="${errorId}"]`)).toBeVisible();
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)
      ).toBe(true);
    }
  });
});
