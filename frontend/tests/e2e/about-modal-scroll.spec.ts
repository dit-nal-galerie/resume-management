import { expect, test } from '@playwright/test';
import { apiPath, gotoPage } from './support';

for (const [width, height] of [
  [320, 400],
  [375, 667],
  [768, 1024],
  [1024, 768],
]) {
  test(`About scrolls inside its panel at ${width}x${height}`, async ({ page }) => {
    test.skip(width < 768, 'mobile E2E: paused until responsive refactor (SCRUM-120)');
    await page.setViewportSize({ width, height });
    await page.route(apiPath('/meanrede'), (route) => route.fulfill({ status: 401 }));
    await page.route(apiPath('/getAnrede'), (route) => route.fulfill({ json: [] }));
    await gotoPage(page, '/resumes');
    await page.getByRole('button', { name: 'Menü', exact: true }).click();
    await page.getByRole('menuitem', { name: /über/i }).click();

    const dialog = page.getByRole('dialog');
    const body = dialog.getByTestId('modal-body');
    const panel = body.locator('..');
    const header = dialog.getByTestId('modal-header');
    const close = dialog.getByRole('button', { name: 'Schließen' });
    const panelBounds = await panel.boundingBox();
    const headerBefore = await header.boundingBox();
    const closeBefore = await close.boundingBox();

    expect(panelBounds).not.toBeNull();
    expect(panelBounds!.x).toBeGreaterThanOrEqual(0);
    expect(panelBounds!.y).toBeGreaterThanOrEqual(0);
    expect(panelBounds!.x + panelBounds!.width).toBeLessThanOrEqual(width);
    expect(panelBounds!.y + panelBounds!.height).toBeLessThanOrEqual(height);
    expect(headerBefore).not.toBeNull();
    expect(headerBefore!.y).toBeGreaterThanOrEqual(0);
    expect(closeBefore).not.toBeNull();
    expect(closeBefore!.y + closeBefore!.height).toBeLessThanOrEqual(height);

    const before = await page.evaluate(() => ({
      documentTop: document.scrollingElement!.scrollTop,
      documentWidth: document.scrollingElement!.scrollWidth,
    }));

    expect(before.documentWidth).toBeLessThanOrEqual(width);
    const canScroll = await body.evaluate((element) => element.scrollHeight > element.clientHeight);

    if (width < 768) expect(canScroll).toBe(true);
    await body.focus();
    await page.keyboard.press('End');
    if (canScroll) {
      await expect.poll(() => body.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
    }
    expect(await dialog.evaluate((element) => element.scrollTop)).toBe(0);
    expect(await page.evaluate(() => document.scrollingElement!.scrollTop)).toBe(
      before.documentTop
    );
    expect((await header.boundingBox())!.y).toBeCloseTo(headerBefore!.y, 0);
    expect((await close.boundingBox())!.y).toBeCloseTo(closeBefore!.y, 0);
    await expect(close).toBeVisible();
    await close.click();
    await expect(dialog).toBeHidden();
  });
}

test('About supports Escape dismissal', async ({ page }) => {
  await page.route(apiPath('/meanrede'), (route) => route.fulfill({ status: 401 }));
  await page.route(apiPath('/getAnrede'), (route) => route.fulfill({ json: [] }));
  await gotoPage(page, '/resumes');
  await page.getByRole('button', { name: 'Menü', exact: true }).click();
  await page.getByRole('menuitem', { name: /über/i }).click();
  const dialog = page.getByRole('dialog');

  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
});
