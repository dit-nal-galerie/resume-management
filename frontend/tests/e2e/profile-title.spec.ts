import { test, expect } from '@playwright/test';
import { apiPath, gotoPage } from './support';

for (const width of [320, 375, 768, 1024]) {
  test(`profile title survives save and reload at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 768 ? 1024 : 667 });
    let title = 0;
    const titles = [
      { id: 0, value: 'profile.title.none', position: 'prefix' },
      { id: 3, value: 'profile.title.doctor', position: 'prefix' },
      { id: 10, value: 'profile.title.msc', position: 'suffix' },
    ];

    await page.route(apiPath('/me/titles'), (route) => route.fulfill({ json: titles }));
    await page.route(apiPath('/getAnrede'), (route) =>
      route.fulfill({ json: [{ id: 1, text: 'db.salutation.mr' }] })
    );
    await page.route(apiPath('/me'), (route) =>
      route.fulfill({
        json: {
          loginid: 1,
          loginname: 'demo',
          name: 'Max',
          email: 'demo@example.com',
          anrede: 1,
          title,
        },
      })
    );
    await page.route(apiPath('/meanrede'), (route) => {
      const selected = titles.find((item) => item.id === title)!;

      return route.fulfill({
        json: {
          name: 'Max',
          anredeText: '',
          titleKey: selected.value,
          titlePosition: selected.position,
        },
      });
    });
    await page.route(apiPath('/me/photo'), (route) => route.fulfill({ status: 404, json: {} }));
    await page.route(apiPath('/me/consent'), (route) =>
      route.fulfill({ json: { success: true, consent: null } })
    );
    await page.route(apiPath('/getResumesWithUsers'), (route) => route.fulfill({ json: [] }));
    await page.route(apiPath('/createOrUpdateUser'), (route) => {
      title = route.request().postDataJSON().title;

      return route.fulfill({ json: { success: true } });
    });
    await gotoPage(page, '/profile');
    const select = page.getByLabel('Titel', { exact: true });

    await expect(select).toHaveValue('0');
    await select.selectOption('3');
    await page.getByLabel(/^Passwort\*?$/i).fill('password');
    await page.getByRole('button', { name: 'Speichern', exact: true }).click();
    await expect.poll(() => title).toBe(3);
    await expect(page).toHaveURL(/\/resumes$/, { timeout: 10000 });
    await expect(page.locator('header')).toContainText('Dr. Max');
    await gotoPage(page, '/profile');
    await expect(select).toHaveValue('3');
    await page.reload();
    await expect(select).toHaveValue('3');
    await select.selectOption('10');
    await page.getByLabel(/^Passwort\*?$/i).fill('password');
    await page.getByRole('button', { name: 'Speichern', exact: true }).click();
    await expect(page).toHaveURL(/\/resumes$/, { timeout: 10000 });
    await expect(page.locator('header')).toContainText('Max, M.Sc.');
    expect(await page.evaluate(() => document.scrollingElement!.scrollWidth <= innerWidth)).toBe(
      true
    );
    await gotoPage(page, '/profile');
    await expect(select).toHaveValue('10');
    expect(await page.evaluate(() => document.scrollingElement!.scrollWidth <= innerWidth)).toBe(
      true
    );
  });
}
