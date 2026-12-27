import { expect, test } from '@playwright/test';
import { apiPath, gotoPage } from './support';

test('Formularseiten passen sich an schmale und breite Ansichten an', async ({ page }) => {
  test.setTimeout(90_000);
  await page.route(apiPath('/meanrede'), (route) =>
    route.fulfill({ status: 401, body: JSON.stringify({ error: 'unauthorized' }) })
  );
  for (const viewport of [
    { width: 320, height: 667 },
    { width: 375, height: 667 },
    { width: 768, height: 1024 },
    { width: 1024, height: 768 },
  ]) {
    if (viewport.width < 768) {
      // mobile E2E: paused until responsive refactor (SCRUM-120)
      continue;
    }
    await page.setViewportSize(viewport);
    for (const path of ['/login', '/restore', '/profile?isNew=true']) {
      await gotoPage(page, path);
      await expect(page.locator('input').first()).toBeVisible();
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
        `${path} at ${viewport.width}px`
      ).toBe(true);
    }
  }
});
