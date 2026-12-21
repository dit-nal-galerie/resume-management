import { test, expect } from '@playwright/test';
import { apiPath, gotoPage } from './support';

for (const width of [320, 375, 768, 1024]) {
  test(`Profilfoto hochladen und löschen ohne Überlauf (${width}px)`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 768 ? 1024 : 667 });
    await page.route(apiPath('/meanrede'), (route) =>
      route.fulfill({ json: { name: 'Demo', anredeText: '' } })
    );
    await page.route(apiPath('/me'), (route) =>
      route.fulfill({ json: { loginname: 'demo', email: 'demo@example.com' } })
    );
    await page.route(apiPath('/getAnrede'), (route) => route.fulfill({ json: [] }));
    await page.route(apiPath('/me/consent'), (route) =>
      route.fulfill({ json: { success: true, consent: null } })
    );
    let uploaded = false;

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
      if (method === 'DELETE') expect(uploaded).toBe(true);

      return route.fulfill({ json: { success: true } });
    });
    await gotoPage(page, '/profile');
    await page.getByLabel('Profilfoto auswählen').setInputFiles({
      name: 'photo.png',
      mimeType: 'image/png',
      buffer: Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/aXcAAAAASUVORK5CYII=',
        'base64'
      ),
    });
    await expect(page.getByAltText('Aktuelles Profilfoto')).toBeVisible();
    await page.getByRole('button', { name: 'Profilfoto löschen' }).click();
    await expect(page.getByText('Kein Profilfoto vorhanden.')).toBeVisible();
    expect(await page.evaluate(() => document.scrollingElement!.scrollWidth <= innerWidth)).toBe(
      true
    );
  });
}
