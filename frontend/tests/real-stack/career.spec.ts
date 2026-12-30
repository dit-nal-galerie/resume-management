import { APIRequestContext, expect, test } from '@playwright/test';
import { gotoPage } from '../e2e/support';

const api = 'http://127.0.0.1:43178';
const pdf = Buffer.from('%PDF-1.4\n% real-stack attachment\n%%EOF\n');

async function cleanup(request: APIRequestContext, identity: number, marker: string) {
  const headers = { 'X-Expected-Login-Id': String(identity) };
  const response = await request.get(`${api}/me/education`, { headers });

  if (!response.ok()) throw new Error(`Cleanup lookup failed for ${marker}`);
  const entries = (await response.json()).entries as Array<{ id: number; institution: string }>;
  const matches = entries.filter((entry) => entry.institution === marker);

  if (matches.length > 1) throw new Error(`Ambiguous cleanup marker ${marker}`);
  if (matches.length === 1) {
    const deletion = await request.delete(`${api}/me/education/${matches[0].id}`, { headers });

    if (!deletion.ok()) throw new Error(`Cleanup failed for ${marker}`);
  }
}

test('real career attachment upload, download and delete', async ({ page }) => {
  const marker = process.env.REAL_STACK_MARKER;
  const loginname = process.env.REAL_STACK_LOGIN;
  const password = process.env.REAL_STACK_PASSWORD;

  if (!marker || !loginname || !password) throw new Error('Missing real-stack environment');
  const filename = `${marker}.pdf`;
  let identity: number | undefined;
  let authenticated = false;

  try {
    // Avoid exposing credentials in Playwright action logs on request failure.
    try {
      const result = await page.request.post(`${api}/login`, {
        data: { loginname, password },
      });

      if (!result.ok()) throw new Error('Login failed');
      authenticated = true;
    } catch {
      throw new Error('Real-stack authentication failed');
    }
    const profile = await page.request.get(`${api}/me`);

    expect(profile.ok()).toBe(true);
    identity = Number((await profile.json()).loginid);
    expect(Number.isSafeInteger(identity) && identity > 0).toBe(true);
    const headers = { 'X-Expected-Login-Id': String(identity) };

    await gotoPage(page, '/career');
    const school = page.locator('section').filter({
      has: page.getByRole('heading', { name: 'Schule', exact: true }),
    });

    await school.getByRole('button', { name: 'Hinzufügen Schule' }).click();
    const dialog = page.getByRole('dialog');

    await dialog.getByLabel('Institution').fill(marker);
    await dialog.getByLabel('Studienfach').fill('Real-stack');
    await dialog.getByLabel('Abschluss').fill('Real-stack');
    await dialog.getByLabel('Startdatum').fill('2020-01-01');
    await dialog.locator('input[type=file]').setInputFiles({
      name: filename,
      mimeType: 'application/pdf',
      buffer: pdf,
    });
    await dialog.getByRole('button', { name: 'Speichern' }).click();
    await expect(dialog).toHaveCount(0);
    const card = school.locator('li').filter({ hasText: marker }).first();

    await expect(card).toBeVisible();
    const list = await page.request.get(`${api}/me/education`, { headers });

    expect(list.ok()).toBe(true);
    const entries = (await list.json()).entries as Array<{ id: number; institution: string }>;
    const matches = entries.filter((entry) => entry.institution === marker);

    expect(matches).toHaveLength(1);
    const entryId = matches[0].id;
    const filesPath = `${api}/me/education/${entryId}/files`;
    const fileList = await page.request.get(filesPath, { headers });

    expect(fileList.ok()).toBe(true);
    const files = (await fileList.json()).files as Array<{ id: number; name: string }>;

    expect(files).toHaveLength(1);
    expect(files[0].name).toBe(filename);
    const downloaded = await page.request.get(`${filesPath}/${files[0].id}`, { headers });

    expect(downloaded.ok()).toBe(true);
    expect(await downloaded.body()).toEqual(pdf);
    const previewResponse = page.waitForResponse(
      (response) => response.url() === `${filesPath}/${files[0].id}` && response.ok()
    );

    await card.getByRole('button', { name: `Vorschau ${filename}` }).click();
    await previewResponse;
    await expect(page.getByRole('dialog').locator('iframe')).toBeVisible();
    await page.keyboard.press('Escape');
    await card.getByRole('button', { name: `Bearbeiten ${marker}` }).click();
    await page
      .getByRole('dialog')
      .getByRole('button', { name: `Löschen ${filename}` })
      .click();
    await page.getByRole('dialog').getByRole('button', { name: 'Speichern' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(card.getByRole('button', { name: `Vorschau ${filename}` })).toHaveCount(0);
    const afterDelete = await page.request.get(filesPath, { headers });

    expect(afterDelete.ok()).toBe(true);
    expect((await afterDelete.json()).files).toEqual([]);
  } finally {
    if (authenticated && identity) {
      await cleanup(page.request, identity, marker);
    }
  }
});
