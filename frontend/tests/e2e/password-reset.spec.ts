import { test, expect } from '@playwright/test';
import { apiPath, gotoPage } from './support';

function luminance(color: string) {
  const channels = color.match(/\d+/g)?.slice(0, 3).map(Number);

  expect(channels).toHaveLength(3);
  const [r, g, b] = channels!.map((channel) => {
    const srgb = channel / 255;

    return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
  });

  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

for (const { path, labels, submit } of [
  {
    path: '/restore',
    labels: [/benutzername|username|loginname/i, /e-mail|email/i],
    submit: /send reset link|link zum zurücksetzen senden/i,
  },
  {
    path: '/reset-password?token=abc123',
    labels: [/new password|neues passwort/i, /confirm password|passwort bestätigen/i],
    submit: /reset password|zurücksetzen/i,
  },
]) {
  test(`Recovery field errors are associated and readable at 320px: ${path}`, async ({ page }) => {
    test.skip(true, 'mobile E2E: paused until responsive refactor (SCRUM-120)');
    await page.setViewportSize({ width: 320, height: 667 });
    await page.route(apiPath('/validate-token'), (route) =>
      route.fulfill({ json: { success: true } })
    );
    await gotoPage(page, path);
    await page.getByRole('button', { name: submit }).click();

    for (const label of labels) {
      const field = page.getByLabel(label);
      const id = await field.getAttribute('id');
      const error = page.getByRole('alert').and(page.locator(`#${id}-error`));

      await expect(field).toHaveAttribute('aria-invalid', 'true');
      await expect(error).toBeVisible();
      await expect(field).toHaveAccessibleDescription(await error.innerText());
      const { foreground, background } = await error.evaluate((el) => {
        let surface: Element | null = el;

        while (surface && getComputedStyle(surface).backgroundColor === 'rgba(0, 0, 0, 0)') {
          surface = surface.parentElement;
        }

        return {
          foreground: getComputedStyle(el).color,
          background: surface ? getComputedStyle(surface).backgroundColor : 'rgb(255, 255, 255)',
        };
      });
      const colors = [luminance(foreground), luminance(background)];
      const contrast = (Math.max(...colors) + 0.05) / (Math.min(...colors) + 0.05);

      expect(contrast).toBeGreaterThanOrEqual(4.5);
    }

    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  });
}

test('Passwort anfordern & zurücksetzen', async ({ page }) => {
  await page.route(apiPath('/request-password-reset'), (route) =>
    route.fulfill({ status: 200, body: JSON.stringify({ success: true, message: 'ok' }) })
  );

  // Token-Prüfung (Phase F): ohne successful validate-token bleibt der Submit-Button gesperrt
  await page.route(apiPath('/validate-token'), (route) =>
    route.fulfill({ status: 200, body: JSON.stringify({ success: true }) })
  );

  await page.route(apiPath('/reset-password'), (route) =>
    route.fulfill({ status: 200, body: JSON.stringify({ success: true }) })
  );

  // --- Link anfordern ---
  await gotoPage(page, '/restore');
  await page.getByLabel(/benutzername|username|loginname/i).fill('demo');
  await page.getByLabel(/e-mail|email/i).fill('demo@example.com');
  await page.getByRole('button', { name: /send reset link|anfordern|link/i }).click();
  await expect(page.getByText(/E-Mail mit Anweisungen|email with instructions/i)).toBeVisible();
  const back = page.getByRole('button', { name: 'Zurück zur Anmeldeseite', exact: true });

  await expect(back.locator('svg[data-icon="angles-left"]')).toHaveAttribute('aria-hidden', 'true');
  await back.press('Space');
  await expect(page).toHaveURL(/\/login$/);

  // --- Passwort zurücksetzen ---
  await gotoPage(page, '/reset-password?token=abc123');
  await page.getByLabel(/new password|neues passwort/i).fill('Passw0rt!');
  await page.getByLabel(/confirm password|passwort bestätigen/i).fill('Passw0rt!');
  await page.getByRole('button', { name: /reset password|zurücksetzen/i }).click();
  await expect(page.getByText(/erfolgreich zurückgesetzt|successfully reset/i)).toBeVisible();
  await expect(back.locator('svg[data-icon="angles-left"]')).toHaveAttribute('aria-hidden', 'true');
});

test('Passwortformulare führen per Zurück-Taste zur Anmeldeseite', async ({ page }) => {
  test.skip(true, 'mobile E2E: paused until responsive refactor (SCRUM-120)');
  await page.setViewportSize({ width: 320, height: 640 });
  await page.route(apiPath('/validate-token'), (route) =>
    route.fulfill({ json: { success: true } })
  );

  for (const path of ['/restore', '/reset-password?token=abc123']) {
    await gotoPage(page, path);
    const back = page.getByRole('button', { name: 'Zurück zur Anmeldeseite', exact: true });

    await expect(back.locator('svg[data-icon="angles-left"]')).toHaveAttribute(
      'aria-hidden',
      'true'
    );
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
    await back.press('Enter');
    await expect(page).toHaveURL(/\/login$/);
  }
});
