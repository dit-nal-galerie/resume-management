import { test, expect } from '@playwright/test';
import { apiPath, gotoPageFresh } from './support';

test.describe('Cookie Consent Banner', () => {
  test.beforeEach(async ({ page }) => {
    // Wie in login.spec: /meanrede 401 -> kein automatischer Redirect
    await page.route(apiPath('/meanrede'), (route) =>
      route.fulfill({ status: 401, body: JSON.stringify({ error: 'unauthorized' }) })
    );
  });

  test('Banner beim ersten Besuch, "Nur notwendige" -> weg nach Reload', async ({ page }) => {
    await gotoPageFresh(page, '/login');

    const banner = page.getByTestId('consent-banner');

    await expect(banner).toBeVisible();
    await expect(page.getByRole('button', { name: 'Alle akzeptieren' })).toBeVisible();

    await page.getByRole('button', { name: 'Nur notwendige' }).click();
    await expect(banner).toBeHidden();

    const stored = await page.evaluate(() =>
      JSON.parse(window.localStorage.getItem('consent.v1') ?? '{}')
    );

    expect(stored.analytics).toBe(false);
    expect(stored.necessary).toBe(true);

    // Nach Reload bleibt die Entscheidung erhalten
    await page.reload();
    await expect(page.getByTestId('consent-banner')).toBeHidden();
  });

  test('"Alle akzeptieren" setzt analytics=true', async ({ page }) => {
    await gotoPageFresh(page, '/login');

    await page.getByRole('button', { name: 'Alle akzeptieren' }).click();
    await expect(page.getByTestId('consent-banner')).toBeHidden();

    const stored = await page.evaluate(() =>
      JSON.parse(window.localStorage.getItem('consent.v1') ?? '{}')
    );

    expect(stored.analytics).toBe(true);
  });

  test('Einstellungen: Notwendig immer aktiv, Analyse wählbar', async ({ page }) => {
    await gotoPageFresh(page, '/login');

    await page.getByRole('button', { name: 'Einstellungen' }).click();

    const necessary = page.getByRole('checkbox', { name: 'Notwendig' });
    const analytics = page.getByRole('checkbox', { name: 'Analyse' });

    await expect(necessary).toBeChecked();
    await expect(necessary).toBeDisabled();
    await expect(analytics).not.toBeChecked();

    await analytics.check();
    await page.getByRole('button', { name: 'Auswahl speichern' }).click();

    await expect(page.getByTestId('consent-banner')).toBeHidden();

    const stored = await page.evaluate(() =>
      JSON.parse(window.localStorage.getItem('consent.v1') ?? '{}')
    );

    expect(stored.analytics).toBe(true);
  });

  test('Einstellungen: Abbrechen speichert nichts', async ({ page }) => {
    await gotoPageFresh(page, '/login');

    await page.getByRole('button', { name: 'Einstellungen' }).click();
    await page.getByRole('button', { name: 'Abbrechen' }).click();

    // Banner bleibt, keine Einwilligung im Speicher
    await expect(page.getByTestId('consent-banner')).toBeVisible();
    const stored = await page.evaluate(() => window.localStorage.getItem('consent.v1'));

    expect(stored).toBeNull();
  });
});
