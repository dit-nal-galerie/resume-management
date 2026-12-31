import { expect, Page, test } from '@playwright/test';
import { apiPath, gotoPage } from './support';

async function expectNoOverflow(page: Page) {
  const widths = await page.evaluate(() => {
    const main = document.querySelector('main')!;
    const documentElement = document.scrollingElement!;

    return {
      main: [main.scrollWidth, main.clientWidth],
      document: [documentElement.scrollWidth, documentElement.clientWidth],
    };
  });

  expect(widths.main[0]).toBeLessThanOrEqual(widths.main[1]);
  expect(widths.document[0]).toBeLessThanOrEqual(widths.document[1]);
}

for (const width of [320, 375, 768, 1024]) {
  test(`profile form and photo preview fit at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 768 ? 1024 : 667 });
    await page.route(apiPath('/meanrede'), (route) =>
      route.fulfill({ json: { name: 'Demo', anredeText: '' } })
    );
    await page.route(apiPath('/me'), (route) =>
      route.fulfill({ json: { loginid: 1, loginname: 'demo', email: 'demo@example.com' } })
    );
    await page.route(apiPath('/getAnrede'), (route) => route.fulfill({ json: [] }));
    await page.route(apiPath('/me/consent'), (route) =>
      route.fulfill({ json: { success: true, consent: null } })
    );
    await page.route(apiPath('/me/photo'), (route) => route.fulfill({ status: 404 }));
    await gotoPage(page, '/profile');
    await expect(page.getByLabel('Profilfoto auswählen')).toBeAttached();
    await expectNoOverflow(page);
    await page.getByLabel('Profilfoto auswählen').setInputFiles({
      name: 'photo.png',
      mimeType: 'image/png',
      buffer: Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/aXcAAAAASUVORK5CYII=',
        'base64'
      ),
    });
    await expectNoOverflow(page);
    await page.getByRole('button', { name: 'Profilfoto vergrößern' }).click();
    const dialog = page.getByRole('dialog', { name: 'Profilfoto in Großansicht' });

    await expect(dialog).toBeVisible();
    expect(await dialog.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(
      true
    );
    await expectNoOverflow(page);
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await gotoPage(page, '/profile?isNew=true');
    await expect(page.getByLabel(/^Loginname$/i)).toBeVisible();
    await expectNoOverflow(page);
  });
}
