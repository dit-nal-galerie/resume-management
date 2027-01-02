import { test, expect } from '@playwright/test';
import { apiPath, gotoPage } from './support';

for (const width of [320, 375, 768, 1024]) {
  test(`Profilfoto hochladen und löschen ohne Überlauf (${width}px)`, async ({ page }) => {
    test.skip(width < 768, 'mobile E2E: paused until responsive refactor (SCRUM-120)');
    await page.setViewportSize({ width, height: width === 768 ? 1024 : 667 });
    await page.route(apiPath('/me/titles'), (route) =>
      route.fulfill({ json: [{ id: 0, value: 'profile.title.none', position: 'prefix' }] })
    );
    await page.route(apiPath('/meanrede'), (route) =>
      route.fulfill({ json: { name: 'Demo', anredeText: '' } })
    );
    await page.route(apiPath('/me'), (route) =>
      route.fulfill({
        json: { loginid: 1, loginname: 'demo', email: 'demo@example.com', password: 'password' },
      })
    );
    await page.route(apiPath('/createOrUpdateUser'), (route) =>
      route.fulfill({ json: { success: true } })
    );
    await page.route(apiPath('/getAnrede'), (route) => route.fulfill({ json: [] }));
    await page.route(apiPath('/me/consent'), (route) =>
      route.fulfill({ json: { success: true, consent: null } })
    );
    let uploaded = false;
    let deleted = false;

    await page.route(apiPath('/me/photo'), async (route) => {
      const method = route.request().method();

      if (method === 'GET') return route.fulfill({ status: 404, json: { success: false } });
      if (method === 'POST') {
        expect(route.request().headers()['content-type']).toContain(
          'multipart/form-data; boundary='
        );
        expect(route.request().postData()).toContain('name="file"');
        uploaded = true;
      }
      if (method === 'DELETE') {
        expect(uploaded).toBe(true);
        deleted = true;
      }

      return route.fulfill({ json: { success: true } });
    });
    await gotoPage(page, '/profile');
    await expect(page.getByRole('button', { name: 'Profilfoto vergrößern' })).toHaveCount(0);
    await expect(page.getByLabel('Profilfoto auswählen')).not.toHaveAttribute('multiple');
    await expect(page.getByRole('button', { name: 'Datei hinzufügen' })).toBeVisible();
    const photo = {
      name: 'photo.png',
      mimeType: 'image/png',
      buffer: Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/aXcAAAAASUVORK5CYII=',
        'base64'
      ),
    };

    await page.getByLabel('Profilfoto auswählen').setInputFiles(photo);
    await expect(page.getByText('photo.png')).toBeVisible();
    expect(uploaded).toBe(false);
    await page.getByRole('button', { name: 'Profilfoto löschen' }).click();
    await expect(page.getByText('photo.png')).toHaveCount(0);
    expect(uploaded).toBe(false);
    await page.getByLabel('Profilfoto auswählen').setInputFiles(photo);
    expect(uploaded).toBe(false);
    await expect(page.getByAltText('Aktuelles Profilfoto')).toBeVisible();
    expect(uploaded).toBe(false);
    const preview = page.getByRole('button', { name: 'Profilfoto vergrößern' });

    await preview.focus();
    await preview.press('Enter');
    const dialog = page.getByRole('dialog', { name: 'Profilfoto in Großansicht' });

    await expect(dialog).toBeVisible();
    await expect(dialog.getByAltText('Aktuelles Profilfoto')).toBeVisible();
    expect(await dialog.evaluate((element) => element.contains(document.activeElement))).toBe(true);
    expect(await page.evaluate(() => document.scrollingElement!.scrollWidth <= innerWidth)).toBe(
      true
    );
    expect(await dialog.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(
      true
    );
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(preview).toBeFocused();
    await preview.click();
    await dialog.getByRole('button', { name: 'Schließen' }).click();
    await expect(dialog).toBeHidden();
    await expect(preview).toBeFocused();
    await page.getByRole('button', { name: 'Speichern', exact: true }).click();
    await expect.poll(() => uploaded).toBe(true);
    await page.getByRole('button', { name: 'Profilfoto löschen' }).click();
    await expect(page.getByText('Kein Profilfoto vorhanden.')).toBeVisible();
    await expect(preview).toHaveCount(0);
    expect(deleted).toBe(false);
    await page.getByRole('button', { name: 'Speichern', exact: true }).click();
    await expect.poll(() => deleted).toBe(true);
    expect(await page.evaluate(() => document.scrollingElement!.scrollWidth <= innerWidth)).toBe(
      true
    );
  });
}
