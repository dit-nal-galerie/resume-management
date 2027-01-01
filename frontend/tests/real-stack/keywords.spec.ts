import { expect, test } from '@playwright/test';

const api = 'http://127.0.0.1:43178';

test('persists a run-scoped profile keyword across reload', async ({ page }) => {
  const marker = process.env.REAL_STACK_MARKER;
  const loginname = process.env.REAL_STACK_LOGIN;
  const password = process.env.REAL_STACK_PASSWORD;
  const email = process.env.REAL_STACK_EMAIL;

  if (!marker || !loginname || !password || !email)
    throw new Error('Missing real-stack environment');

  const registration = await page.request.post(`${api}/createOrUpdateUser`, {
    data: { isNew: true, loginname, password, password2: password, email, name: marker, anrede: 1 },
  });

  expect(registration.status()).toBe(201);
  await page.addInitScript(() => {
    localStorage.setItem('i18nextLng', 'de');
    localStorage.setItem(
      'consent.v1',
      JSON.stringify({ necessary: true, analytics: false, ts: Date.now(), version: 1 })
    );
  });
  await page.goto('/login');
  await page.getByLabel(/benutzername|loginname/i).fill(loginname);
  await page.getByLabel(/^passwort$/i).fill(password);
  await page.getByRole('button', { name: /anmelden/i }).click();
  await expect(page).toHaveURL(/resumes/);

  const sqlCheck = async () => {
    const result = await page.request.get(`${api}/__real_stack_keyword_check`);

    expect(result.status()).toBe(200);

    return (await result.json()).keywords;
  };

  expect([null, '']).toContain(await sqlCheck());
  const openKeywords = async () => {
    await page.getByRole('button', { name: 'Menü' }).click();
    await page.getByRole('menuitem', { name: 'Keywords' }).click();

    return page.getByRole('dialog');
  };
  let dialog = await openKeywords();

  await dialog.getByRole('button', { name: 'Schlüsselwort hinzufügen' }).click();
  await dialog.getByLabel('Neues Schlüsselwort').fill(marker);
  const saved = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === '/me/keywords' && response.request().method() === 'PUT'
  );

  await dialog.getByRole('button', { name: 'Hinzufügen', exact: true }).click();
  const response = await saved;

  expect(response.status()).toBe(200);
  expect(response.request().postDataJSON()).toEqual({ keywords: [marker] });
  await expect(dialog.getByText(marker, { exact: true })).toBeVisible();
  expect(await sqlCheck()).toBe(marker);
  await page.reload();
  dialog = await openKeywords();
  await expect(dialog.getByText(marker, { exact: true })).toBeVisible();
  expect(await sqlCheck()).toBe(marker);
});
