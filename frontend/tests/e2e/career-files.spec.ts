import { expect, test } from '@playwright/test';
import translations from '../../src/utils/i18n/locales/de/translation.json';
import { apiPath, gotoPage } from './support';

const labels = (translations as unknown as { careerFiles: Record<string, string> }).careerFiles;

// A one-page PDF with a black square on a white page; offsets are byte offsets in the PDF.
function previewPdf(): Buffer {
  const content = '0 0 0 rg\n25 25 50 50 re f\n';
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 100 100] /Contents 4 0 R >>',
    `<< /Length ${Buffer.byteLength(content)} >>\nstream\n${content}endstream`,
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = [0];

  objects.forEach((object, index) => {
    offsets.push(Buffer.byteLength(pdf));
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xref = Buffer.byteLength(pdf);

  pdf += `xref\n0 ${offsets.length}\n0000000000 65535 f \n`;
  pdf += offsets
    .slice(1)
    .map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`)
    .join('');
  pdf += `trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;

  return Buffer.from(pdf);
}

test('multiple career attachments are sent separately', async ({ page }) => {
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
  const uploaded: string[] = [];
  const files: Array<{
    id: number;
    name: string;
    mime: string;
    size: number;
    displayOrder: number;
    revision: number;
  }> = [];
  let failSecond = false;

  await page.route(apiPath('/me/education/7'), (route) =>
    route.fulfill({
      json: {
        success: true,
        entry: {
          ...route.request().postDataJSON(),
          id: 7,
        },
      },
    })
  );
  await page.route(apiPath('/me/education/7/files'), async (route) => {
    if (route.request().method() === 'POST') {
      const body = route.request().postData() ?? '';

      uploaded.push(body);
      if (failSecond && body.includes('failed.pdf')) {
        await route.fulfill({
          status: 413,
          json: { success: false, error: 'backend.error.validation.quotaExceeded' },
        });

        return;
      }
      const name = ['first.pdf', 'second.pdf', 'saved.pdf', 'failed.pdf', 'skipped.pdf'].find(
        (item) => body.includes(item)
      )!;

      const file = {
        id: files.length + 1,
        name,
        mime: 'application/pdf',
        size: 8,
        displayOrder: files.length,
        revision: 1,
      };

      files.push(file);
      await route.fulfill({ status: 201, json: { success: true, file } });

      return;
    }
    await route.fulfill({ json: { success: true, files } });
  });
  await gotoPage(page, '/career');
  const section = page.locator('section').filter({
    has: page.getByRole('heading', { name: 'Schule', exact: true }),
  });

  await section.getByRole('button', { name: 'Bearbeiten Test school' }).click();
  const dialog = page.getByRole('dialog');

  await dialog.locator('input[type=file]').setInputFiles([
    { name: 'first.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4') },
    { name: 'second.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4') },
  ]);
  expect(uploaded).toHaveLength(0);
  await dialog.getByRole('button', { name: 'Abbrechen' }).click();
  await expect(dialog).toHaveCount(0);
  expect(uploaded).toHaveLength(0);
  await section.getByRole('button', { name: 'Bearbeiten Test school' }).click();
  await dialog.locator('input[type=file]').setInputFiles([
    { name: 'first.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4') },
    { name: 'second.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4') },
  ]);
  await dialog.getByRole('button', { name: 'Speichern' }).click();
  await expect.poll(() => uploaded.length).toBe(2);
  expect(uploaded[0]).toContain('first.pdf');
  expect(uploaded[1]).toContain('second.pdf');
  await expect(dialog).toHaveCount(0);
  await expect(section.getByRole('button', { name: `${labels.preview} second.pdf` })).toBeVisible();

  failSecond = true;
  await section.getByRole('button', { name: 'Bearbeiten Test school' }).click();
  await dialog.locator('input[type=file]').setInputFiles([
    { name: 'saved.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4') },
    { name: 'failed.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4') },
    { name: 'skipped.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4') },
  ]);
  expect(uploaded).toHaveLength(2);
  await dialog.getByRole('button', { name: 'Speichern' }).click();
  await expect(dialog.getByRole('alert')).toContainText(labels.quotaExceeded);
  await expect(dialog.getByRole('alert')).toContainText(translations.careerDraft.rejectedBlocked);
  await expect(dialog.getByRole('alert')).toContainText('nicht atomar');
  await expect(dialog.getByText('saved.pdf')).toBeVisible();
  expect(uploaded).toHaveLength(4);
  expect(uploaded[2]).toContain('saved.pdf');
  expect(uploaded[3]).toContain('failed.pdf');
  await expect(dialog.getByText('skipped.pdf')).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Speichern' })).toBeDisabled();
  await dialog.getByRole('button', { name: 'Abbrechen' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(section.getByRole('button', { name: `${labels.preview} saved.pdf` })).toBeVisible();
  failSecond = false;
  await section.getByRole('button', { name: 'Bearbeiten Test school' }).click();
  await dialog.locator('input[type=file]').setInputFiles([
    { name: 'failed.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4') },
    { name: 'skipped.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4') },
  ]);
  await dialog.getByRole('button', { name: 'Speichern' }).click();
  await expect(dialog).toHaveCount(0);
  expect(uploaded).toHaveLength(6);
  expect(uploaded[4]).toContain('failed.pdf');
  expect(uploaded[5]).toContain('skipped.pdf');
  expect(files.map((file) => file.name)).toEqual([
    'first.pdf',
    'second.pdf',
    'saved.pdf',
    'failed.pdf',
    'skipped.pdf',
  ]);
});

test('attachment size and quota errors are distinguishable', async ({ page }) => {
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
  let posts = 0;
  const uploaded: string[] = [];

  await page.route(apiPath('/me/education/7'), (route) =>
    route.fulfill({ json: { success: true, entry: { ...route.request().postDataJSON(), id: 7 } } })
  );
  await page.route(apiPath('/me/education/7/files'), (route) => {
    if (route.request().method() === 'POST') {
      posts++;
      const body = route.request().postData() ?? '';

      uploaded.push(body.includes('large.pdf') ? 'large.pdf' : 'small.pdf');

      return route.fulfill({
        status: 413,
        json: {
          success: false,
          error: body.includes('large.pdf')
            ? 'backend.error.validation.fileTooLarge'
            : 'backend.error.validation.quotaExceeded',
        },
      });
    }

    return route.fulfill({ json: { success: true, files: [] } });
  });
  await gotoPage(page, '/career');
  const section = page.locator('section').filter({
    has: page.getByRole('heading', { name: 'Schule', exact: true }),
  });

  await section.getByRole('button', { name: 'Bearbeiten Test school' }).click();
  const dialog = page.getByRole('dialog');
  const input = dialog.locator('input[type=file]');

  await input.evaluate((element) => {
    const data = new DataTransfer();

    data.items.add(
      new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'large.pdf', { type: 'application/pdf' })
    );
    const fileInput = element as HTMLInputElement;

    fileInput.files = data.files;
    fileInput.dispatchEvent(new Event('change', { bubbles: true }));
  });
  expect(posts).toBe(0);
  await dialog.getByRole('button', { name: 'Speichern' }).click();
  await expect(dialog.getByRole('alert')).toContainText(labels.fileTooLarge);
  expect(posts).toBe(1);
  await dialog.getByRole('button', { name: 'Abbrechen' }).click();
  await expect(dialog).toHaveCount(0);
  await section.getByRole('button', { name: 'Bearbeiten Test school' }).click();
  await input.setInputFiles({
    name: 'small.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4'),
  });
  expect(posts).toBe(1);
  await dialog.getByRole('button', { name: 'Speichern' }).click();
  await expect(dialog.getByRole('alert')).toContainText(labels.quotaExceeded);
  expect(posts).toBe(2);
  expect(uploaded).toEqual(['large.pdf', 'small.pdf']);
});

for (const [type, heading, title, entry] of [
  [
    'education',
    'Schule',
    'Test school',
    { institution: 'Test school', field_of_study: 'Math', qualification: 'Degree' },
  ],
  [
    'experience',
    'Arbeit',
    'Test employer',
    { employer: 'Test employer', position: 'Developer', responsibilities: 'Testing' },
  ],
] as const) {
  test(`${type} attachments can be uploaded and deleted`, async ({ page }) => {
    const files: Array<{
      id: number;
      name: string;
      mime: string;
      size: number;
      displayOrder: number;
      revision: number;
    }> = [];
    let uploaded = false;
    let deleted = false;

    await page.route(apiPath('/me'), (route) =>
      route.fulfill({ json: { loginid: 1, loginname: 'demo', sid: 'a'.repeat(43) } })
    );
    await page.route(apiPath('/meanrede'), (route) =>
      route.fulfill({ json: { name: 'Demo', anredeText: '' } })
    );
    for (const careerType of ['education', 'experience']) {
      await page.route(apiPath(`/me/${careerType}`), (route) =>
        route.fulfill({
          json: {
            success: true,
            entries:
              careerType === type
                ? [{ ...entry, id: 7, category: heading, start_date: '2020-01-01', end_date: null }]
                : [],
          },
        })
      );
    }
    await page.route(apiPath(`/me/${type}/7`), (route) =>
      route.fulfill({
        json: {
          success: true,
          entry: { ...entry, id: 7, category: heading, start_date: '2020-01-01', end_date: null },
        },
      })
    );
    await page.route(apiPath(`/me/${type}/7/files`), async (route) => {
      if (route.request().method() === 'POST') {
        expect(route.request().headers()['content-type']).toContain('multipart/form-data');
        expect(route.request().postData()).toContain('certificate.pdf');
        uploaded = true;
        const file = {
          id: 11,
          name: 'certificate.pdf',
          mime: 'application/pdf',
          size: 12,
          displayOrder: 0,
          revision: 1,
        };

        files.push(file);
        await route.fulfill({ status: 201, json: { success: true, file } });

        return;
      }
      await route.fulfill({ json: { success: true, files } });
    });
    await page.route(apiPath(`/me/${type}/7/files/11`), async (route) => {
      expect(route.request().method()).toBe('DELETE');
      deleted = true;
      files.length = 0;
      await route.fulfill({ json: { success: true } });
    });
    await gotoPage(page, '/career');
    const section = page
      .locator('section')
      .filter({ has: page.getByRole('heading', { name: heading, exact: true }) });

    await section.getByRole('button', { name: `Bearbeiten ${title}` }).click();
    const dialog = page.getByRole('dialog');

    await expect(dialog.getByRole('button', { name: 'Datei hinzufügen' })).toBeVisible();
    await expect(dialog.locator('input[type=file]')).toHaveAttribute('multiple');
    await dialog.locator('input[type=file]').setInputFiles({
      name: 'certificate.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('%PDF-1.4 test'),
    });
    await expect(dialog.getByText('certificate.pdf')).toBeVisible();
    expect(uploaded).toBe(false);
    await dialog.getByRole('button', { name: 'Speichern' }).click();
    await expect.poll(() => uploaded).toBe(true);
    await expect(dialog).toHaveCount(0);
    await section.getByRole('button', { name: `Bearbeiten ${title}` }).click();
    await dialog.getByRole('button', { name: `${labels.delete} certificate.pdf` }).click();
    await expect(dialog.getByText('certificate.pdf')).toHaveCount(0);
    expect(deleted).toBe(false);
    await dialog.getByRole('button', { name: 'Speichern' }).click();
    await expect.poll(() => deleted).toBe(true);
    await expect(dialog).toHaveCount(0);
  });
}

test('attachment preview, mouse and keyboard ordering, persistence and conflict recovery', async ({
  page,
}) => {
  let files = [
    { id: 11, name: 'first.pdf', mime: 'application/pdf', size: 12, displayOrder: 0, revision: 1 },
    { id: 12, name: 'second.pdf', mime: 'application/pdf', size: 12, displayOrder: 1, revision: 1 },
    { id: 13, name: 'third.pdf', mime: 'application/pdf', size: 12, displayOrder: 2, revision: 1 },
  ];
  let conflict = false;
  const requests: Array<Array<{ id: number; revision: number }>> = [];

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
  await page.route(apiPath('/me/education/7/files'), async (route) => {
    if (route.request().method() === 'PUT') {
      const { files: submitted } = route.request().postDataJSON() as {
        files: Array<{ id: number; revision: number }>;
      };

      requests.push(submitted);
      if (conflict) {
        conflict = false;
        files = [...files].reverse().map((file, displayOrder) => ({
          ...file,
          displayOrder,
          revision: file.revision + 1,
        }));
        await route.fulfill({
          status: 409,
          json: { success: false, error: 'backend.error.conflict.staleCareerFiles' },
        });

        return;
      }
      files = submitted.map(({ id }, displayOrder) => ({
        ...files.find((file) => file.id === id)!,
        displayOrder,
        revision: files.find((file) => file.id === id)!.revision + 1,
      }));
      await route.fulfill({ json: { success: true } });

      return;
    }
    await route.fulfill({ json: { success: true, files } });
  });
  await page.route(apiPath('/me/education/7/files/11'), (route) =>
    route.fulfill({ contentType: 'application/pdf', body: previewPdf() })
  );
  await gotoPage(page, '/career');
  const section = page.locator('section').filter({
    has: page.getByRole('heading', { name: 'Schule', exact: true }),
  });
  const list = section.locator('li.career-thumbnail');
  const previews = () => list.getByRole('button', { name: new RegExp(`^${labels.preview} `) });
  const previewLabels = () =>
    previews().evaluateAll((buttons) => buttons.map((button) => button.getAttribute('aria-label')));

  await expect(list).toHaveCount(3);
  const download = page.waitForResponse(
    (response) =>
      apiPath('/me/education/7/files/11')(new URL(response.url())) &&
      response.request().method() === 'GET' &&
      response.ok()
  );

  await section.getByRole('button', { name: `${labels.preview} first.pdf` }).click();
  await download;
  const dialog = page.getByRole('dialog', { name: 'first.pdf' });
  const canvas = dialog.locator('canvas[aria-label="first.pdf"]');

  await expect(canvas).toBeVisible();
  await expect(dialog.getByRole('status')).toHaveCount(0);
  await expect(dialog.getByRole('alert')).toHaveCount(0);
  await expect(dialog.locator('iframe')).toHaveCount(0);
  const pixels = await canvas.evaluate((element: HTMLCanvasElement) => {
    const context = element.getContext('2d')!;
    const pixel = (x: number, y: number) => Array.from(context.getImageData(x, y, 1, 1).data);

    return {
      width: element.width,
      height: element.height,
      corner: pixel(5, 5),
      center: pixel(Math.floor(element.width / 2), Math.floor(element.height / 2)),
    };
  });

  expect(pixels.width).toBe(150);
  expect(pixels.height).toBe(150);
  expect(pixels.corner).toEqual([255, 255, 255, 255]);
  expect(pixels.center).toEqual([0, 0, 0, 255]);
  await page.keyboard.press('Escape');

  const right = section.getByRole('button', { name: `${labels.moveRight} first.pdf` });

  await list.nth(0).hover();
  await right.click();
  await expect.poll(() => requests.length).toBe(1);
  await expect(right).toBeEnabled();
  await list.nth(1).hover();
  await right.click();
  await expect.poll(() => requests.length).toBe(2);
  await expect
    .poll(previewLabels)
    .toEqual([
      `${labels.preview} second.pdf`,
      `${labels.preview} third.pdf`,
      `${labels.preview} first.pdf`,
    ]);
  expect(requests[1]).toEqual([
    { id: 12, revision: 2 },
    { id: 13, revision: 2 },
    { id: 11, revision: 2 },
  ]);
  const up = section.getByRole('button', { name: `${labels.moveLeft} first.pdf` });

  await expect(up).toBeEnabled();
  await up.focus();
  await page.keyboard.press('Enter');
  await expect.poll(() => requests.length).toBe(3);
  await expect
    .poll(previewLabels)
    .toEqual([
      `${labels.preview} second.pdf`,
      `${labels.preview} first.pdf`,
      `${labels.preview} third.pdf`,
    ]);
  expect(requests[0]).toEqual([
    { id: 12, revision: 1 },
    { id: 11, revision: 1 },
    { id: 13, revision: 1 },
  ]);
  await page.reload();
  await page.addStyleTag({ content: '.tsqd-parent-container { display: none !important; }' });
  await expect
    .poll(previewLabels)
    .toEqual([
      `${labels.preview} second.pdf`,
      `${labels.preview} first.pdf`,
      `${labels.preview} third.pdf`,
    ]);

  conflict = true;
  const thirdLeft = section.getByRole('button', { name: `${labels.moveLeft} third.pdf` });

  await thirdLeft.focus();
  await page.keyboard.press('Enter');
  await expect(section.getByRole('alert')).toContainText(labels.conflict);
  await expect
    .poll(previewLabels)
    .toEqual([
      `${labels.preview} third.pdf`,
      `${labels.preview} first.pdf`,
      `${labels.preview} second.pdf`,
    ]);
  const secondLeft = section.getByRole('button', { name: `${labels.moveLeft} second.pdf` });

  await expect(secondLeft).toBeEnabled();
  await secondLeft.focus();
  await page.keyboard.press('Enter');
  await expect(section.getByRole('alert')).toHaveCount(0);
  await expect
    .poll(previewLabels)
    .toEqual([
      `${labels.preview} third.pdf`,
      `${labels.preview} second.pdf`,
      `${labels.preview} first.pdf`,
    ]);
  expect(requests[requests.length - 1]).toEqual([
    { id: 13, revision: 5 },
    { id: 12, revision: 5 },
    { id: 11, revision: 5 },
  ]);
});
