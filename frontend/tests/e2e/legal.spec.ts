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

  test('Das Menü auf /privacy bleibt im Querformat per Tastatur und Maus erreichbar', async ({
    page,
  }) => {
    test.skip(true, 'mobile E2E: paused until responsive refactor (SCRUM-120)');
    await page.setViewportSize({ width: 568, height: 320 });
    await page.route(apiPath('/meanrede'), (route) =>
      route.fulfill({ json: { name: 'Demo', anredeText: 'Hallo' } })
    );
    await gotoPage(page, '/privacy');

    const trigger = page.getByRole('button', { name: 'Menü', exact: true });
    const menu = page.getByRole('menu');
    const first = menu.getByRole('menuitem', { name: 'Neue Bewerbung' });
    const last = menu.getByRole('menuitem', { name: 'Über', exact: true });

    await trigger.press('ArrowDown');
    const expectedItems = [
      'Neue Bewerbung',
      'Lebenslauf',
      'Fähigkeiten',
      'Bewerbungen',
      'Profil bearbeiten',
      'Zugangsdaten ändern',
      'Ausloggen',
      'Über',
    ];

    await expect(menu.getByRole('menuitem')).toHaveCount(expectedItems.length);
    for (const name of expectedItems) {
      await expect(menu.getByRole('menuitem', { name, exact: true })).toHaveCount(1);
    }
    await page.keyboard.press('End');
    await expect(last).toHaveAttribute('data-focus', '');
    await expect(last).toHaveCSS('min-height', '44px');
    await expect(last).toHaveCSS('box-shadow', /rgb\(37, 99, 235\)/);
    await expect(last).toBeInViewport({ ratio: 1 });
    await page.keyboard.press('Home');
    await expect(first).toHaveAttribute('data-focus', '');
    await expect(first).toBeInViewport({ ratio: 1 });
    await page.keyboard.press('Escape');
    await expect(trigger).toBeFocused();

    await trigger.click();
    await first.hover();
    const scrollY = await page.evaluate(() => window.scrollY);

    await page.mouse.wheel(0, 300);
    await expect(last).toBeInViewport({ ratio: 1 });
    expect(await page.evaluate(() => window.scrollY)).toBe(scrollY);
    await last.click();
    await expect(page.getByRole('dialog')).toBeVisible();
  });
});
