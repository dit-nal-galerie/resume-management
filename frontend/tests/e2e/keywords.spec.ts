import { test, expect } from '@playwright/test';
import { apiPath, gotoPage } from './support';

for (const viewport of [
  { width: 320, height: 640 },
  { width: 375, height: 667 },
  { width: 768, height: 1024 },
  { width: 1024, height: 768 },
]) {
  test(`Keywords menu dialog at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    let keywords = 'old, react';
    let saveRequests = 0;

    await page.route(apiPath('/meanrede'), (route) =>
      route.fulfill({ json: { name: 'Demo', anredeText: '' } })
    );
    await page.route(apiPath('/me'), (route) =>
      route.fulfill({ json: { loginid: 1, loginname: 'demo', keywords } })
    );
    await page.route(apiPath('/getAnrede'), (route) => route.fulfill({ json: [] }));
    await page.route(apiPath('/me/photo'), (route) => route.fulfill({ status: 404 }));
    await page.route(apiPath('/me/consent'), (route) =>
      route.fulfill({
        json: {
          success: true,
          consent: { necessary: true, analytics: false, withdrawnAt: null, version: 1 },
        },
      })
    );
    await page.route(apiPath('/me/keywords'), (route) => {
      saveRequests++;
      const values = route.request().postDataJSON().keywords as string[];

      if (values.some((value) => value.includes(' '))) {
        return route.fulfill({
          status: 400,
          json: { success: false, error: 'backend.error.validation.invalidKeywords' },
        });
      }
      keywords = values.join(', ');

      return route.fulfill({ json: { success: true, keywords: values } });
    });
    await gotoPage(page, '/profile');
    await expect(page.getByLabel('Schlüsselwörter')).toHaveCount(0);
    await page.getByRole('button', { name: 'Menü' }).click();
    await page.getByRole('menuitem', { name: 'Keywords' }).click();
    const dialog = page.getByRole('dialog', { name: 'Profil-Schlüsselwörter' });
    const input = dialog.getByLabel('Neues Schlüsselwort');

    await expect(dialog.getByText('old', { exact: true })).toBeVisible();
    await expect(dialog.getByText('react', { exact: true })).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Schlüsselwörter generieren' })).toHaveCount(0);
    await dialog.getByRole('button', { name: 'Schlüsselwort hinzufügen' }).click();
    await input.fill('project, management');
    await input.press('Enter');
    await expect(dialog.getByText('project', { exact: true })).toBeVisible();
    await expect(dialog.getByText('management', { exact: true })).toBeVisible();
    expect(saveRequests).toBe(1);
    await dialog.getByRole('button', { name: 'Schlüsselwort hinzufügen' }).click();
    await input.fill('discarded');
    await dialog.getByRole('button', { name: 'Abbrechen' }).click();
    await expect(input).toHaveCount(0);
    await dialog.getByRole('button', { name: 'management verschieben' }).press('ArrowLeft');
    await expect.poll(() => keywords).toBe('old, react, management, project');
    await dialog.locator('li[data-keyword-index]').filter({ hasText: 'old' }).hover();
    await dialog
      .getByRole('button', { name: /old.*(entfernen|löschen)|(entfernen|löschen).*old/i })
      .click();
    await expect(dialog.getByText('old', { exact: true })).toHaveCount(0);
    await expect(dialog.getByText('Schlüsselwörter gespeichert.')).toBeVisible();
    expect(keywords).toBe('react, management, project');
    expect(saveRequests).toBe(3);
    await dialog.getByRole('button', { name: 'Schließen' }).click();
    await page.getByRole('button', { name: 'Menü' }).click();
    await page.getByRole('menuitem', { name: 'Keywords' }).click();
    const reopened = page.getByRole('dialog', { name: 'Profil-Schlüsselwörter' });

    await expect(reopened.getByText('react', { exact: true })).toBeVisible();
    await expect(reopened.getByText('project', { exact: true })).toBeVisible();
    await expect(reopened.getByText('management', { exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.scrollingElement!.scrollWidth <= innerWidth)).toBe(
      true
    );
  });
}

test('Keywords disables adding at the 20 keyword limit', async ({ page }) => {
  const keywords = Array.from({ length: 20 }, (_, index) => `kw${index}`);
  let saveRequests = 0;

  await page.route(apiPath('/meanrede'), (route) =>
    route.fulfill({ json: { name: 'Demo', anredeText: '' } })
  );
  await page.route(apiPath('/me'), (route) =>
    route.fulfill({ json: { loginid: 1, loginname: 'demo', keywords: keywords.join(', ') } })
  );
  await page.route(apiPath('/getAnrede'), (route) => route.fulfill({ json: [] }));
  await page.route(apiPath('/me/photo'), (route) => route.fulfill({ status: 404 }));
  await page.route(apiPath('/me/consent'), (route) =>
    route.fulfill({
      json: {
        success: true,
        consent: { necessary: true, analytics: false, withdrawnAt: null, version: 1 },
      },
    })
  );
  await page.route(apiPath('/me/keywords'), (route) => {
    saveRequests++;

    return route.fulfill({
      status: 400,
      json: { success: false, error: 'backend.error.validation.invalidKeywords' },
    });
  });
  await gotoPage(page, '/profile');
  await page.getByRole('button', { name: 'Menü' }).click();
  await page.getByRole('menuitem', { name: 'Keywords' }).click();
  const dialog = page.getByRole('dialog', { name: 'Profil-Schlüsselwörter' });
  const list = dialog.getByRole('list', { name: 'Schlüsselwörter' });

  await expect(list.locator('li[data-keyword-index]')).toHaveCount(20);
  const addButton = dialog.getByRole('button', { name: 'Schlüsselwort hinzufügen' });

  await expect(addButton).toBeVisible();
  await expect(addButton).toBeDisabled();
  await expect(list.locator('li[data-keyword-index]')).toHaveCount(20);
  for (const keyword of keywords) {
    await expect(list.getByText(keyword, { exact: true })).toBeVisible();
  }
  expect(saveRequests).toBe(0);
});
