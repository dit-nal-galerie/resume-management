import { test, expect, type Locator, type Page } from '@playwright/test';
import { apiPath, gotoPage } from './support';

const assertSelectIndicatorSpacing = async (select: Locator, expectedText?: string) => {
  await expect(select).toBeVisible();
  await expect(select).toHaveCSS('appearance', 'none');

  const geometry = await select.evaluate((element) => {
    const indicator = element.parentElement?.querySelector('svg');
    const rect = element.getBoundingClientRect();
    const indicatorRect = indicator?.getBoundingClientRect();
    const style = window.getComputedStyle(element);
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d')!;
    const selectElement = element as HTMLSelectElement;
    const selectedText = selectElement.selectedOptions[0].text;

    context.font = style.font;
    const textWidth = context.measureText(selectedText).width;
    const contentStart =
      rect.left + Number.parseFloat(style.borderLeftWidth) + Number.parseFloat(style.paddingLeft);
    const contentEnd =
      rect.right -
      Number.parseFloat(style.borderRightWidth) -
      Number.parseFloat(style.paddingRight);

    return {
      selectedText,
      textWidth,
      contentWidth: contentEnd - contentStart,
      laneGap: (indicatorRect?.left ?? 0) - contentEnd,
      indicatorVisible: Boolean(indicatorRect?.width && indicatorRect.width > 0),
      paddingRight: Number.parseFloat(style.paddingRight),
      height: rect.height,
    };
  });

  if (expectedText !== undefined) expect(geometry.selectedText).toBe(expectedText);
  expect(geometry.indicatorVisible).toBe(true);
  expect(geometry.paddingRight).toBeGreaterThanOrEqual(32);
  expect(geometry.laneGap).toBeGreaterThanOrEqual(4);
  expect(geometry.textWidth).toBeLessThanOrEqual(geometry.contentWidth);

  const indicator = select.locator('xpath=..').locator('svg');

  await expect(indicator).toHaveAttribute('aria-hidden', 'true');
  await expect(indicator).toHaveCSS('pointer-events', 'none');

  return geometry;
};

const assertNativeKeyboardSelection = async (
  select: Locator,
  key: 'ArrowDown' | 'ArrowUp',
  nextValue: string,
  originalValue: string
) => {
  await select.focus();
  await select.press(key);
  await expect(select).toHaveValue(nextValue);
  await select.selectOption(originalValue);
  await expect(select).toHaveValue(originalValue);
};

const assertTouchActivation = async (page: Page, select: Locator) => {
  const box = (await select.boundingBox())!;

  await select.evaluate((element) => {
    element.removeAttribute('data-native-select-touch');
    element.addEventListener(
      'click',
      (event) => element.setAttribute('data-native-select-touch', String(event.isTrusted)),
      { once: true }
    );
  });
  await page.touchscreen.tap(box.x + box.width - 4, box.y + box.height / 2);
  await expect(select).toHaveAttribute('data-native-select-touch', 'true');
  await page.keyboard.press('Escape');
};

test.describe('Shared native select indicators', () => {
  test.use({ hasTouch: true });
  test.setTimeout(60_000);

  for (const [width, height] of [
    [320, 640],
    [375, 667],
    [768, 1024],
    [1024, 768],
  ]) {
    test(`keeps every native select clear and in-viewport at ${width}px`, async ({ page }) => {
      test.skip(width < 768, 'mobile E2E: paused until responsive refactor (SCRUM-120)');
      await page.setViewportSize({ width, height });

      const states = [
        { stateid: 1, text: 'backend.db.state.registered' },
        { stateid: 2, text: 'backend.db.state.invited_to_meeting' },
        { stateid: 3, text: 'backend.db.state.offer_received' },
      ];
      const anreden = [
        { id: 1, text: 'backend.db.salutation.mr' },
        { id: 2, text: 'backend.db.salutation.mrs' },
        { id: 3, text: 'backend.db.salutation.diverse' },
      ];
      const contact = {
        contactid: 42,
        vorname: 'Alex',
        name: 'Example',
        email: 'alex@example.org',
        anrede: 3,
        company: 10,
        ref: 1,
      };
      const resume = {
        resumeId: 123,
        ref: 1,
        position: 'Frontend',
        stateId: 1,
        stateText: 'backend.db.state.registered',
        link: '',
        comment: '',
        created: '2026-01-01',
        company: { companyId: 10, name: 'Example GmbH' },
        recrutingCompany: null,
        contactCompany: contact,
        contactRecrutingCompany: null,
      };

      await page.route(apiPath('/meanrede'), (route) =>
        route.fulfill({ json: { name: 'Demo', anredeText: '' } })
      );
      await page.route(apiPath('/getAnrede'), (route) => route.fulfill({ json: anreden }));
      await page.route(apiPath('/getStates'), (route) => route.fulfill({ json: states }));
      await page.route(apiPath('/me'), (route) =>
        route.fulfill({
          json: {
            loginid: 1,
            loginname: 'demo',
            name: 'Demo User',
            email: 'demo@example.org',
            anrede: 3,
          },
        })
      );
      await page.route(apiPath('/resume/123'), (route) => route.fulfill({ json: resume }));
      await page.route(apiPath('/getResumesWithUsers'), (route) =>
        route.fulfill({ json: [resume] })
      );
      await page.route(apiPath('/resume/123/history'), (route) => route.fulfill({ json: [] }));

      const locales = [
        {
          value: 'de',
          languageText: 'Deutsch',
          statusText: 'Zu Besprechung eingeladen',
          menu: 'Men\u00fc',
          salutation: 'Anrede',
          companyContact: 'Firmenkontakt',
          changeStatus: 'Status \u00e4ndern',
          newStatus: 'Neuer Status',
          history: 'Historie',
        },
        {
          value: 'en',
          languageText: 'English',
          statusText: 'Invited to meeting',
          menu: 'Menu',
          salutation: 'Salutation',
          companyContact: 'Company Contact',
          changeStatus: 'Change Status',
          newStatus: 'New Status',
          history: 'History',
        },
      ];

      for (const locale of locales) {
        await gotoPage(page, '/login');
        const language = page.getByRole('combobox', { name: 'Select language' });

        await language.selectOption(locale.value);
        const languageVisual = await assertSelectIndicatorSpacing(language, locale.languageText);
        const menu = page.getByRole('button', { name: locale.menu, exact: true });

        await expect(menu).toBeVisible();
        expect(languageVisual.height).toBe(42);
        expect(languageVisual.height).toBe((await menu.boundingBox())!.height);
        expect(languageVisual.height).toBeLessThanOrEqual(44);
        expect(
          (await language.locator('xpath=../..').boundingBox())!.height
        ).toBeGreaterThanOrEqual(44);
        await assertNativeKeyboardSelection(
          language,
          locale.value === 'de' ? 'ArrowDown' : 'ArrowUp',
          locale.value === 'de' ? 'en' : 'de',
          locale.value
        );
        await assertTouchActivation(page, language);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);

        await gotoPage(page, '/profile');
        const profileSelect = page.getByLabel(locale.salutation, { exact: true });

        await expect(profileSelect.locator('option')).toHaveCount(4);
        await profileSelect.selectOption('3');
        await assertSelectIndicatorSpacing(profileSelect, 'Diverse');
        await assertNativeKeyboardSelection(profileSelect, 'ArrowUp', '2', '3');
        await assertTouchActivation(page, profileSelect);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);

        await gotoPage(page, '/resume/123');
        const resumeStatus = page.getByLabel('Status', {
          exact: true,
        });

        await expect(resumeStatus.locator('option')).toHaveCount(4);
        await resumeStatus.selectOption('2');
        await assertSelectIndicatorSpacing(resumeStatus, locale.statusText);
        await assertNativeKeyboardSelection(resumeStatus, 'ArrowUp', '1', '2');
        await assertTouchActivation(page, resumeStatus);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);

        const contactSection = page.locator('section').filter({
          has: page.getByRole('heading', { name: locale.companyContact, exact: true }),
        });

        await contactSection
          .getByRole('button', { name: locale.value === 'de' ? 'Bearbeiten' : 'Edit', exact: true })
          .click();
        const contactSelect = page.getByLabel(locale.salutation, { exact: true });

        await expect(contactSelect.locator('option')).toHaveCount(3);
        await assertSelectIndicatorSpacing(contactSelect, 'Diverse');
        await assertNativeKeyboardSelection(contactSelect, 'ArrowUp', '2', '3');
        await assertTouchActivation(page, contactSelect);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);

        await gotoPage(page, '/resumes');
        await page.getByRole('button', { name: locale.changeStatus, exact: true }).click();
        const statusModalSelect = page.getByLabel(locale.newStatus, { exact: true });

        await expect(statusModalSelect.locator('option')).toHaveCount(3);
        await statusModalSelect.selectOption('2');
        await assertSelectIndicatorSpacing(statusModalSelect, locale.statusText);
        await assertNativeKeyboardSelection(statusModalSelect, 'ArrowUp', '1', '2');
        await assertTouchActivation(page, statusModalSelect);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
        await page.keyboard.press('Escape');

        await page.getByRole('button', { name: locale.history, exact: true }).click();
        const historySelect = page.getByRole('dialog').getByLabel('Status', { exact: true });

        await expect(historySelect.locator('option')).toHaveCount(3);
        await historySelect.selectOption('2');
        await assertSelectIndicatorSpacing(historySelect, locale.statusText);
        await assertNativeKeyboardSelection(historySelect, 'ArrowUp', '1', '2');
        await assertTouchActivation(page, historySelect);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
      }
    });
  }
});
