import { expect, test } from '@playwright/test';
import translations from '../../src/utils/i18n/locales/de/translation.json';
import { apiPath, gotoPage } from './support';

for (const touch of [false, true]) {
  test.describe(touch ? 'touch' : 'desktop pointer', () => {
    test.use({ hasTouch: touch });
    for (const viewport of [
      { width: 375, height: 667 },
      { width: 768, height: 1024 },
    ]) {
      test(`saved thumbnail actions at ${viewport.width}px`, async ({ page }) => {
        await page.setViewportSize(viewport);
        await page.route(
          (url) => url.origin !== `http://localhost:${process.env.E2E_PORT ?? '3000'}`,
          (route) => route.fulfill({ status: 404, json: { success: false } })
        );
        await page.route(apiPath('/me'), (route) =>
          route.fulfill({ json: { loginid: 1, loginname: 'demo', sid: 'a'.repeat(43) } })
        );
        await page.route(apiPath('/meanrede'), (route) =>
          route.fulfill({ json: { name: 'Demo', anredeText: '' } })
        );
        for (const type of ['education', 'experience']) {
          await page.route(apiPath(`/me/${type}`), (route) =>
            route.fulfill({
              json: {
                success: true,
                entries:
                  type === 'education'
                    ? [
                        {
                          id: 7,
                          category: 'Schule',
                          institution: 'Test school',
                          field_of_study: 'Math',
                          qualification: 'Degree',
                          start_date: '2020-01-01',
                          end_date: null,
                        },
                      ]
                    : [],
              },
            })
          );
        }
        let files = [
          {
            id: 1,
            name: 'one.pdf',
            mime: 'application/pdf',
            size: 8,
            revision: 1,
            displayOrder: 0,
          },
          {
            id: 2,
            name: 'two.pdf',
            mime: 'application/pdf',
            size: 8,
            revision: 1,
            displayOrder: 1,
          },
        ];
        let mutations = 0;

        await page.route(apiPath('/me/education/7/files'), async (route) => {
          if (route.request().method() === 'PUT') {
            mutations++;
            const order: { id: number }[] = route.request().postDataJSON().files;

            files = order.map(({ id }, index) => ({
              ...files.find((f) => f.id === id)!,
              displayOrder: index,
              revision: 2,
            }));
          }
          await route.fulfill({ json: { success: true, files } });
        });
        await page.route(apiPath('/me/education/7/files/1'), async (route) => {
          if (route.request().method() === 'DELETE') {
            mutations++;
            files = files.filter((f) => f.id !== 1);
            await route.fulfill({ json: { success: true } });
          } else {
            await route.fulfill({ contentType: 'application/pdf', body: '%PDF-1.4' });
          }
        });
        const responses = Promise.all(
          ['/me/education', '/me/education/7/files'].map((path) =>
            page.waitForResponse(
              (response) =>
                apiPath(path)(new URL(response.url())) && response.request().method() === 'GET',
              { timeout: 15_000 }
            )
          )
        );

        await gotoPage(page, '/career');
        for (const response of await responses) {
          expect(response.status()).toBe(200);
        }
        const preview = page.getByRole('button', {
          name: `${translations.careerFiles.preview} one.pdf`,
        });
        const firstRemove = page.getByRole('button', {
          name: `${translations.careerFiles.deleteFile} one.pdf`,
        });

        await expect(page.getByText('Test school')).toBeVisible({ timeout: 15_000 });
        await expect(preview).toBeVisible({ timeout: 15_000 });
        await page.mouse.move(0, 0);
        await expect(preview.locator('svg[data-icon="file-lines"]')).toBeVisible();
        await expect(preview.getByText(translations.careerFiles.preview)).toBeVisible();
        const previewBox = await preview.boundingBox();

        expect(previewBox!.width).toBeLessThanOrEqual(touch ? 288 : 144);
        expect(previewBox!.width).toBeGreaterThan(touch ? 144 : 100);
        if (touch) {
          await expect(firstRemove).toHaveCSS('opacity', '1');
          await expect(firstRemove).toHaveCSS('pointer-events', 'auto');
        }
        if (await page.evaluate(() => matchMedia('(hover: hover) and (pointer: fine)').matches)) {
          await expect(firstRemove).toHaveCSS('opacity', '0');
          await expect(firstRemove).toHaveCSS('pointer-events', 'none');
          await firstRemove.focus();
          await expect(firstRemove).toHaveCSS('opacity', '1');
          await expect(firstRemove).toHaveCSS('pointer-events', 'auto');
          await firstRemove.blur();
        }

        await preview.hover();
        await expect(firstRemove).toHaveCSS('opacity', '1');
        expect(mutations).toBe(0);
        await preview.focus();
        await page.keyboard.press('Enter');
        await expect(page.getByRole('dialog', { name: 'one.pdf' })).toBeVisible();
        await page.keyboard.press('Escape');
        const move = page.getByRole('button', {
          name: `${translations.careerFiles.moveRight} one.pdf`,
        });

        await move.focus();
        await page.keyboard.press('Enter');
        await expect.poll(() => mutations).toBe(1);
        await expect(
          page.getByRole('button', { name: `${translations.careerFiles.moveLeft} one.pdf` })
        ).toBeEnabled();
        const remove = page.getByRole('button', {
          name: `${translations.careerFiles.deleteFile} one.pdf`,
        });
        const size = await remove.boundingBox();

        expect(size!.width).toBeGreaterThanOrEqual(44);
        expect(size!.height).toBeGreaterThanOrEqual(44);
        const icon = await remove.locator('.career-thumbnail-action-icon').boundingBox();

        expect(icon!.width).toBe(22);
        expect(icon!.height).toBe(22);
        const left = await page
          .getByRole('button', { name: `${translations.careerFiles.moveLeft} one.pdf` })
          .boundingBox();
        const right = await page
          .getByRole('button', { name: `${translations.careerFiles.moveRight} one.pdf` })
          .boundingBox();

        expect(left!.x + left!.width).toBeLessThanOrEqual(right!.x);
        expect(size!.y + size!.height).toBeLessThanOrEqual(right!.y);
        // The item moved; a fine pointer must first enter its new thumbnail.
        await preview.hover();
        await remove.click();
        await expect(preview).toHaveCount(0);
        expect(mutations).toBe(2);
        expect(
          await page.evaluate(() => document.scrollingElement!.scrollWidth <= innerWidth)
        ).toBe(true);
      });
    }
  });
}
