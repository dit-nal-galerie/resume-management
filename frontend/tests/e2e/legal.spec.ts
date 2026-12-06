import { test, expect } from '@playwright/test';
import { apiPath, gotoPage } from './support';

test.describe('Rechtsseiten Datenschutz + Impressum (S-02)', () => {
  test.beforeEach(async ({ page }) => {
    // Wie in login.spec: /meanrede 401 -> kein automatischer Redirect
    await page.route(apiPath('/meanrede'), (route) =>
      route.fulfill({ status: 401, body: JSON.stringify({ error: 'unauthorized' }) })
    );
  });

  test('/privacy öffnet ohne Login mit deutschem Text', async ({ page }) => {
    await gotoPage(page, '/privacy');

    await expect(page).toHaveURL('/privacy');
    await expect(
      page.getByRole('heading', { level: 1, name: 'Datenschutzerklärung' })
    ).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Verantwortlicher' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Ihre Rechte' })).toBeVisible();
    await expect(page.getByTestId('legal-placeholder-hint')).toBeVisible();
    // Kein Logout-Eintrag auf öffentlichen Seiten ohne Login
    await page.getByRole('button', { name: 'Menü' }).click();
    await expect(page.getByRole('menuitem', { name: 'Ausloggen' })).toHaveCount(0);
    await expect(page.getByRole('menuitem', { name: 'Über' })).toBeVisible();
  });

  test('/impressum öffnet ohne Login mit Anbieterangaben', async ({ page }) => {
    await gotoPage(page, '/impressum');

    await expect(page).toHaveURL('/impressum');
    await expect(page.getByRole('heading', { level: 1, name: 'Impressum' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Anbieter' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Urheberrecht' })).toBeVisible();
    await expect(page.getByTestId('legal-placeholder-hint')).toBeVisible();
  });

  test('Navigation über den Über-Dialog führt zu den Rechtsseiten', async ({ page }) => {
    await gotoPage(page, '/login');

    await page.getByRole('button', { name: 'Menü' }).click();
    await page.getByRole('menuitem', { name: 'Über' }).click();

    const dialog = page.getByRole('dialog');

    await expect(dialog).toBeVisible();

    await dialog.getByRole('link', { name: 'Datenschutz' }).click();
    await expect(page).toHaveURL('/privacy');
    await expect(
      page.getByRole('heading', { level: 1, name: 'Datenschutzerklärung' })
    ).toBeVisible();

    // Rückweg über denselben Dialog zum Impressum
    await page.getByRole('button', { name: 'Menü' }).click();
    await page.getByRole('menuitem', { name: 'Über' }).click();
    await page.getByRole('dialog').getByRole('link', { name: 'Impressum' }).click();
    await expect(page).toHaveURL('/impressum');
    await expect(page.getByRole('heading', { level: 1, name: 'Impressum' })).toBeVisible();
  });
});
