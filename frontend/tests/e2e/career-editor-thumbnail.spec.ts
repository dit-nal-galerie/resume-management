import { expect, test } from '@playwright/test';
import translations from '../../src/utils/i18n/locales/de/translation.json';
import { apiPath, gotoPage } from './support';

function syntheticPdf() {
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Contents 4 0 R >>',
    '<< /Length 0 >>\nstream\n\nendstream',
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = [0];

  objects.forEach((object, i) => {
    offsets.push(Buffer.byteLength(pdf));
    pdf += `${i + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xref = Buffer.byteLength(pdf);

  pdf += `xref\n0 5\n0000000000 65535 f \n`;
  offsets.slice(1).forEach((offset) => {
    pdf += `${String(offset).padStart(10, '0')} 00000 n \n`;
  });

  return Buffer.from(`${pdf}trailer\n<< /Size 5 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
}

for (const viewport of [
  { width: 375, height: 667 },
  { width: 768, height: 1024 },
]) {
  test(`saved thumbnail and staged controls at ${viewport.width}px`, async ({ page }) => {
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
    let mutations = 0;

    await page.route(apiPath('/me/education/7/files'), (route) => {
      if (route.request().method() !== 'GET') mutations++;

      return route.fulfill({
        json: {
          files: [
            { id: 1, name: 'saved.png', mime: 'image/png', size: 68, revision: 1, displayOrder: 0 },
            {
              id: 2,
              name: 'saved.pdf',
              mime: 'application/pdf',
              size: 8,
              revision: 1,
              displayOrder: 1,
            },
          ],
        },
      });
    });
    await page.route(apiPath('/me/education/7/files/1'), (route) =>
      route.fulfill({
        contentType: 'image/png',
        body: Buffer.from(
          'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/aXcAAAAASUVORK5CYII=',
          'base64'
        ),
      })
    );
    await page.route(apiPath('/me/education/7/files/2'), (route) =>
      route.fulfill({ contentType: 'application/pdf', body: syntheticPdf() })
    );
    await gotoPage(page, '/career');
    await page.getByRole('button', { name: 'Bearbeiten Test school' }).click();
    const dialog = page.getByRole('dialog');
    const savedImagePreview = dialog.getByRole('button', {
      name: `${translations.careerFiles.preview} saved.png`,
    });
    const image = savedImagePreview.locator('img');

    await expect(image).toBeVisible();
    await savedImagePreview.focus();
    await page.keyboard.press('Enter');
    await expect(dialog.getByAltText('saved.png')).toBeVisible();
    await page.keyboard.press('Space');
    await expect(dialog.getByAltText('saved.png')).toHaveCount(0);
    const savedPreview = dialog.getByRole('button', {
      name: `${translations.careerFiles.preview} saved.pdf`,
    });

    await expect(savedPreview.locator('svg[data-icon="file-lines"]')).toBeVisible();
    await savedPreview.click();
    await expect(dialog.getByRole('region', { name: 'saved.pdf' }).locator('canvas')).toBeVisible();
    await expect(dialog.getByRole('status')).toHaveCount(0);
    await savedPreview.click();
    await expect
      .poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth))
      .toBeGreaterThan(0);
    await dialog.locator('input[type=file]').setInputFiles({
      name: 'bad.svg',
      mimeType: 'image/svg+xml',
      buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>'),
    });
    await expect(dialog.getByRole('alert')).toContainText(translations.careerFiles.invalidType);
    await expect(dialog.getByText('bad.svg')).toHaveCount(0);
    await dialog.locator('input[type=file]').setInputFiles({
      name: 'new.pdf',
      mimeType: 'application/pdf',
      buffer: syntheticPdf(),
    });
    const preview = dialog.getByRole('button', {
      name: `${translations.careerFiles.preview} new.pdf`,
    });

    await expect(preview.locator('svg[data-icon="file-lines"]')).toBeVisible();
    const previewSize = await preview.boundingBox();

    expect(previewSize!.width).toBeGreaterThanOrEqual(44);
    expect(previewSize!.height).toBeGreaterThanOrEqual(44);
    await preview.focus();
    await page.keyboard.press('Enter');
    await expect(dialog.getByRole('region', { name: 'new.pdf' }).locator('canvas')).toBeVisible();
    await expect(dialog.getByRole('status')).toHaveCount(0);
    await preview.click();
    await expect(dialog.getByRole('region', { name: 'new.pdf' })).toHaveCount(0);
    await dialog.locator('input[type=file]').setInputFiles({
      name: 'invalid.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('<script>not a PDF</script>'),
    });
    await dialog
      .getByRole('button', { name: `${translations.careerFiles.preview} invalid.pdf` })
      .click();
    await expect(dialog.getByRole('alert')).toContainText(translations.careerFiles.pdfError);
    await dialog
      .getByRole('button', { name: `${translations.careerFiles.preview} invalid.pdf` })
      .click();
    await dialog.locator('input[type=file]').setInputFiles({
      name: 'new.png',
      mimeType: 'image/png',
      buffer: Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/aXcAAAAASUVORK5CYII=',
        'base64'
      ),
    });
    const stagedImage = dialog.getByRole('button', {
      name: `${translations.careerFiles.preview} new.png`,
    });

    await stagedImage.click();
    await expect(dialog.getByAltText('new.png')).toBeVisible();
    await stagedImage.click();
    await expect(dialog.getByAltText('new.png')).toHaveCount(0);
    const move = dialog.getByRole('button', { name: `${translations.careerFiles.moveUp} new.pdf` });

    await move.focus();
    await page.keyboard.press('Enter');
    await page.keyboard.press('Enter');
    await expect(dialog.locator('li').first()).toContainText('new.pdf');
    const remove = dialog.getByRole('button', {
      name: `${translations.careerFiles.delete} saved.png`,
    });

    await expect(remove.locator('svg[data-icon="trash-can"]')).toBeVisible();
    expect(
      await remove.evaluate((el) => {
        const rect = el.getBoundingClientRect();

        return rect.width >= 44 && rect.height >= 44;
      })
    ).toBe(true);
    await remove.click();
    await expect(image).toHaveCount(0);
    expect(mutations).toBe(0);
    expect(await page.evaluate(() => document.scrollingElement!.scrollWidth <= innerWidth)).toBe(
      true
    );
    await dialog.getByRole('button', { name: translations.career.cancel }).click();
  });
}
