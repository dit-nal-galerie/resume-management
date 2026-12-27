import { expect, test, type Locator, type Page } from '@playwright/test';
import { apiPath, gotoPage, gotoPageFresh } from './support';

test.setTimeout(90_000);

async function checkModal(page: Page, dialog: Locator, mustScroll = true) {
  const body = dialog.getByTestId('modal-body');
  const actions = dialog.getByTestId('modal-actions');

  await expect(dialog).toBeVisible();
  const before = await actions.boundingBox();

  expect(before).not.toBeNull();
  expect(before!.y).toBeGreaterThanOrEqual(0);
  expect(before!.y + before!.height).toBeLessThanOrEqual(page.viewportSize()!.height);
  const dimensions = await body.evaluate((element) => ({
    height: element.clientHeight,
    scrollHeight: element.scrollHeight,
    width: element.clientWidth,
    scrollWidth: element.scrollWidth,
  }));

  expect(dimensions.scrollWidth).toBeLessThanOrEqual(dimensions.width);
  if (mustScroll) expect(dimensions.scrollHeight).toBeGreaterThan(dimensions.height);
  if (mustScroll) {
    await body.focus();
    await page.keyboard.press('End');
    await expect.poll(() => body.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
    await body.evaluate((element) => {
      element.scrollTop = element.scrollHeight;
    });
  }
  const after = await actions.boundingBox();

  expect(after!.y).toBeCloseTo(before!.y, 0);
  expect(await page.evaluate(() => document.scrollingElement!.scrollWidth)).toBeLessThanOrEqual(
    page.viewportSize()!.width
  );
}

test.beforeEach(async ({ page }) => {
  await page.route(apiPath('/meanrede'), (route) => route.fulfill({ status: 401 }));
  await page.route(apiPath('/getAnrede'), (route) => route.fulfill({ json: [] }));
  await page.route(apiPath('/getStates'), (route) =>
    route.fulfill({ json: [{ stateid: 1, text: 'Eingetragen' }] })
  );
});

async function mockAuthenticatedSession(page: Page) {
  await page.route(apiPath('/me'), (route) =>
    route.fulfill({ json: { loginid: 1, name: 'Test' } })
  );
  await page.route(apiPath('/me/consent'), (route) =>
    route.fulfill({ json: { success: true, consent: null } })
  );
  await page.route(apiPath('/meanrede'), (route) =>
    route.fulfill({ json: { name: 'Test', anredeText: '' } })
  );
}

for (const [width, height] of [
  [320, 400],
  [375, 667],
  [768, 1024],
  [1024, 768],
]) {
  test(`long About and history dialogs remain usable at ${width}x${height}`, async ({ page }) => {
    test.skip(width < 768, 'mobile E2E: paused until responsive refactor (SCRUM-120)');
    await mockAuthenticatedSession(page);
    await page.setViewportSize({ width, height });
    await page.route(apiPath('/getResumesWithUsers'), (route) =>
      route.fulfill({
        json: [{ resumeId: 123, position: 'Frontend', stateId: 1, stateText: 'Eingetragen' }],
      })
    );
    await page.route(apiPath('/resume/123/history'), (route) =>
      route.fulfill({
        json: Array.from({ length: 50 }, (_, i) => ({
          status: `Eintrag ${i} ${'x'.repeat(90)}`,
          date: '2026-01-01',
        })),
      })
    );
    await gotoPage(page, '/resumes');
    await page.getByRole('button', { name: 'Menü', exact: true }).click();
    await page.getByRole('menuitem', { name: /über/i }).click();
    const about = page.getByRole('dialog');

    await checkModal(page, about, width < 768);
    await about.getByRole('button', { name: 'Schließen' }).click();
    await page.getByRole('button', { name: 'Historie', exact: true }).click();
    const history = page.getByRole('dialog', { name: 'Frontend' });

    await expect(history.getByText(/Eintrag 49/)).toHaveCount(1);
    await checkModal(page, history);
    await expect(history.getByText(/Eintrag 49/)).toBeVisible();
    await history.getByRole('button', { name: 'Abbrechen' }).click();
    await expect(history).toBeHidden();
  });
}

test('company, contact and selection dialogs keep actions visible on a short screen', async ({
  page,
}) => {
  test.skip(true, 'mobile E2E: paused until responsive refactor (SCRUM-120)');
  await mockAuthenticatedSession(page);
  await page.setViewportSize({ width: 320, height: 400 });
  const companies = Array.from({ length: 30 }, (_, i) => ({
    companyId: i + 1,
    name: `Firma ${i}`,
    city: 'Berlin',
  }));
  const contacts = Array.from({ length: 30 }, (_, i) => ({
    contactid: i + 1,
    name: `Kontakt ${i}`,
    company: 1,
  }));

  await page.route(apiPath('/companies'), (route) => route.fulfill({ json: companies }));
  await page.route(apiPath('/contacts'), (route) => route.fulfill({ json: contacts }));
  await gotoPage(page, '/resume/0');
  const company = page.locator('section').filter({
    has: page.getByRole('heading', { name: 'Firma', exact: true }),
  });

  await company.getByRole('button', { name: 'Neue Firma' }).click();
  let dialog = page.getByRole('dialog');

  await checkModal(page, dialog);
  await dialog.getByLabel('Name', { exact: true }).fill('Test GmbH');
  await dialog.getByRole('button', { name: 'Speichern', exact: true }).click();
  await company.getByRole('button', { name: 'Firma auswählen' }).click();
  dialog = page.getByRole('dialog');
  const companyHeaderBefore = await dialog.getByTestId('modal-header').boundingBox();

  expect(companyHeaderBefore).not.toBeNull();
  await checkModal(page, dialog);
  expect((await dialog.getByTestId('modal-header').boundingBox())!.y).toBeCloseTo(
    companyHeaderBefore!.y,
    0
  );
  await expect(dialog.getByRole('button', { name: 'Schließen' })).toBeVisible();
  await expect(dialog.getByText(/Firma 29/)).toBeVisible();
  await dialog.getByRole('button', { name: 'Wählen' }).last().click();
  const contact = page.locator('section').filter({
    has: page.getByRole('heading', { name: 'Firmenkontakt', exact: true }),
  });

  await contact.getByRole('button', { name: 'Neuer Kontakt' }).click();
  dialog = page.getByRole('dialog');
  await checkModal(page, dialog);
  await dialog.getByRole('button', { name: 'Abbrechen' }).click();
  await contact.getByRole('button', { name: 'Kontakt auswählen' }).click();
  dialog = page.getByRole('dialog');
  await checkModal(page, dialog);
  await dialog.getByRole('button', { name: 'Kontakt 29' }).click();
  await expect(contact.getByText('Kontakt 29')).toBeVisible();
  await page.getByRole('combobox', { name: 'Select language' }).selectOption('en');
  const englishCompany = page.locator('section').filter({
    has: page.getByRole('heading', { name: 'Company', exact: true }),
  });

  await englishCompany.getByRole('button', { name: 'Select company' }).click();
  dialog = page.getByRole('dialog', { name: 'Select company' });
  await checkModal(page, dialog);
  await expect(dialog.getByRole('button', { name: 'Choose' })).toHaveCount(30);
  await dialog.getByRole('button', { name: 'Close' }).click();
});

test('consent settings actions remain visible on a short screen', async ({ page }) => {
  test.skip(true, 'mobile E2E: paused until responsive refactor (SCRUM-120)');
  await page.setViewportSize({ width: 375, height: 320 });
  await gotoPageFresh(page, '/login');
  await page.getByRole('button', { name: 'Einstellungen' }).click();
  const dialog = page.getByRole('dialog');

  await checkModal(page, dialog);
  await dialog.getByRole('checkbox', { name: 'Analyse' }).check();
  await dialog.getByRole('button', { name: 'Auswahl speichern' }).click();
  await expect(page.getByTestId('consent-banner')).toBeHidden();
});

test('status date picker works inside a short dialog', async ({ page }) => {
  test.skip(true, 'mobile E2E: paused until responsive refactor (SCRUM-120)');
  await mockAuthenticatedSession(page);
  await page.setViewportSize({ width: 320, height: 400 });
  await page.route(apiPath('/getResumesWithUsers'), (route) =>
    route.fulfill({
      json: [{ resumeId: 123, position: 'Frontend', stateId: 1, stateText: 'Eingetragen' }],
    })
  );
  await gotoPage(page, '/resumes');
  await page.getByRole('button', { name: 'Status ändern', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Frontend' });

  await checkModal(page, dialog, false);
  await dialog.locator('#status-date').click();
  const calendar = dialog.locator('.react-datepicker__portal');

  await expect(calendar).toBeVisible();
  await calendar
    .locator('.react-datepicker__day:not(.react-datepicker__day--outside-month)')
    .first()
    .click();
  await expect(calendar).toBeHidden();
  await expect(dialog.getByRole('button', { name: 'Abbrechen' })).toBeVisible();
  await dialog.getByRole('button', { name: 'Abbrechen' }).click();
});
