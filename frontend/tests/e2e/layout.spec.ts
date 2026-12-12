import { test, expect } from '@playwright/test';
import { apiPath, gotoPage } from './support';

const routes = [
  '/',
  '/login',
  '/profile',
  '/resumes',
  '/resume/0',
  '/resume/1',
  '/changeaccess',
  '/restore',
  '/reset-password?token=abc',
  '/privacy',
  '/impressum',
];

test.beforeEach(async ({ page }) => {
  const replies: Record<string, unknown> = {
    '/meanrede': { name: 'Demo', anredeText: '' },
    '/me': { loginid: 1, loginname: 'demo', name: 'Demo', email: 'demo@example.org', anrede: 1 },
    '/getAnrede': [],
    '/getStates': [],
    '/getResumesWithUsers': [],
    '/resume/1': {
      resumeId: 1,
      ref: 0,
      position: 'Entwickler',
      stateId: 0,
      stateText: '',
      link: '',
      comment: '',
      created: '2026-01-01',
      company: null,
      recrutingCompany: null,
      contactCompany: null,
      contactRecrutingCompany: null,
    },
    '/validate-token': { success: true },
  };

  for (const [path, body] of Object.entries(replies)) {
    await page.route(apiPath(path), (route) => route.fulfill({ json: body }));
  }
});

for (const width of [320, 375, 768, 1280]) {
  test(`Fußbereich und Dokumentbreite auf allen Routen bei ${width}px`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width, height: width === 768 ? 1024 : 667 });
    for (const route of routes) {
      await gotoPage(page, route);
      const footer = page.getByRole('contentinfo');

      await expect(footer).toBeVisible();
      await expect(footer).toContainText('©');
      await expect(footer.getByRole('link', { name: 'Datenschutz' })).toHaveAttribute(
        'href',
        '/privacy'
      );
      await expect(footer.getByRole('link', { name: 'Impressum' })).toHaveAttribute(
        'href',
        '/impressum'
      );
      await expect(page.getByRole('banner')).toBeVisible();
      // Wait for the lazy route's actual content, not just its loading fallback.
      await expect(page.getByRole('main').getByRole('status')).toHaveCount(0);
      const dimensions = await page.evaluate(() => ({
        scrollWidth: document.scrollingElement!.scrollWidth,
        innerWidth: window.innerWidth,
        footerHeight: document.querySelector('footer')!.getBoundingClientRect().height,
      }));

      expect(dimensions.scrollWidth, route).toBeLessThanOrEqual(dimensions.innerWidth);
      expect(dimensions.footerHeight, route).toBeLessThanOrEqual(76);
    }
  });
}

test('Kopf- und Fußbereich bleiben beim Scrollen am Fensterrand', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await gotoPage(page, '/privacy');
  await expect(page.getByRole('heading', { level: 1, name: 'Datenschutzerklärung' })).toBeVisible();
  const main = page.getByRole('main');

  await main.focus();
  await page.keyboard.press('End');
  await expect.poll(() => main.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
  const geometry = await page.evaluate(() => ({
    scrollY: window.scrollY,
    headerTop: document.querySelector('header')!.getBoundingClientRect().top,
    footerBottom: document.querySelector('footer')!.getBoundingClientRect().bottom,
    height: window.innerHeight,
  }));

  expect(geometry.scrollY).toBe(0);
  expect(Math.abs(geometry.headerTop - 4)).toBeLessThanOrEqual(1);
  expect(Math.abs(geometry.footerBottom - (geometry.height - 4))).toBeLessThanOrEqual(1);
  await page.getByRole('contentinfo').getByRole('link', { name: 'Impressum' }).click();
  await expect(page).toHaveURL('/impressum');
  await expect(page.getByRole('heading', { level: 1, name: 'Impressum' })).toBeVisible();
});

for (const width of [320, 375, 768, 1024, 1440]) {
  test(`Bewerbungsraster nutzt den Body und scrollt bei ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 768 ? 1024 : 667 });
    await page.route(apiPath('/getResumesWithUsers'), (route) =>
      route.fulfill({
        json: Array.from({ length: 12 }, (_, index) => ({
          resumeId: index + 1,
          position: `Bewerbung ${index + 1}`,
          stateId: 1,
          stateText: '',
          created: '2026-01-01',
          company: { name: 'Beispiel GmbH' },
          recrutingCompany: null,
        })),
      })
    );
    await gotoPage(page, '/resumes');
    await expect(page.getByRole('heading', { name: 'Bewerbung 1', exact: true })).toBeVisible();

    const main = page.getByRole('main');
    const grid = main.locator('.grid').first();
    const geometry = await main.evaluate((element) => {
      const shell = element.parentElement!;
      const list = element.firstElementChild as HTMLElement;
      const grid = list.querySelector('.grid') as HTMLElement;
      const shellStyle = getComputedStyle(shell);
      const listStyle = getComputedStyle(list);
      const mainStyle = getComputedStyle(element);
      const headerStyle = getComputedStyle(shell.querySelector('header')!);
      const footerStyle = getComputedStyle(shell.querySelector('footer')!);

      return {
        pageWidth: document.scrollingElement!.scrollWidth,
        mainWidth: element.clientWidth,
        mainBoxWidth: element.getBoundingClientRect().width,
        mainScrollWidth: element.scrollWidth,
        listWidth: list.getBoundingClientRect().width,
        gridWidth: grid.getBoundingClientRect().width,
        mainLeft: element.getBoundingClientRect().left,
        gridLeft: grid.getBoundingClientRect().left,
        columns: getComputedStyle(grid).gridTemplateColumns.split(' ').length,
        padding: [listStyle.paddingTop, listStyle.paddingLeft, listStyle.paddingRight],
        mainPadding: [mainStyle.paddingLeft, mainStyle.paddingRight],
        shellPadding: [shellStyle.paddingTop, shellStyle.paddingRight],
        gap: shellStyle.gap,
        background: shellStyle.backgroundColor,
        regionBackgrounds: [
          headerStyle.backgroundColor,
          mainStyle.backgroundColor,
          footerStyle.backgroundColor,
        ],
        regionColors: [headerStyle.color, mainStyle.color, footerStyle.color],
        regionPadding: [headerStyle.padding, mainStyle.padding, footerStyle.padding],
        regionRadii: [headerStyle.borderRadius, mainStyle.borderRadius, footerStyle.borderRadius],
      };
    });

    expect(geometry.pageWidth).toBeLessThanOrEqual(width);
    expect(geometry.mainScrollWidth).toBeLessThanOrEqual(geometry.mainWidth);
    expect(geometry.mainBoxWidth).toBeCloseTo(width - 16, 0);
    expect(geometry.mainLeft).toBeCloseTo(8, 0);
    expect(geometry.listWidth).toBeCloseTo(geometry.mainWidth - 32, 0);
    expect(geometry.gridWidth).toBeCloseTo(geometry.mainWidth - 32, 0);
    expect(geometry.gridLeft).toBeCloseTo(geometry.mainLeft + 16, 0);
    expect(geometry.padding).toEqual(['24px', '0px', '0px']);
    expect(geometry.mainPadding).toEqual(['16px', '16px']);
    expect(geometry.columns).toBe(width < 768 ? 1 : 2);
    expect(geometry.shellPadding).toEqual(['4px', '8px']);
    expect(geometry.gap).toBe('8px');
    expect(geometry.background).toBe('rgb(217, 217, 217)');
    expect(geometry.regionBackgrounds).toEqual([
      'rgb(31, 41, 55)',
      'rgb(255, 255, 255)',
      'rgb(31, 41, 55)',
    ]);
    expect(geometry.regionColors).toEqual([
      'rgb(255, 255, 255)',
      'rgb(51, 51, 51)',
      'rgb(255, 255, 255)',
    ]);
    expect(geometry.regionPadding).toEqual(['16px', '16px', '16px']);
    expect(geometry.regionRadii).toEqual(['8px', '8px', '8px']);
    await expect(grid.getByRole('heading')).toHaveCount(12);

    const header = await page.getByRole('banner').boundingBox();
    const footer = await page.getByRole('contentinfo').boundingBox();

    await main.evaluate((element) => {
      element.scrollTop = element.scrollHeight;
    });
    expect(await main.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
    expect((await page.getByRole('banner').boundingBox())!.y).toBe(header!.y);
    expect((await page.getByRole('contentinfo').boundingBox())!.y).toBe(footer!.y);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
  });
}

test.describe('Footer touch targets', () => {
  test.use({ locale: 'en-EN' });

  test('both links remain at least 44×44px without overflow at 320px in EN and DE', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 667 });
    await gotoPage(page, '/login');

    const footer = page.getByRole('contentinfo');
    const language = page.getByRole('combobox', { name: 'Select language' });

    for (const { locale, labels } of [
      { locale: 'en', labels: ['Privacy', 'Imprint'] },
      { locale: 'de', labels: ['Datenschutz', 'Impressum'] },
    ]) {
      await language.selectOption(locale);
      const boxes = [];

      for (const label of labels) {
        const link = footer.getByRole('link', { name: label, exact: true });

        await expect(link).toBeVisible();
        const box = await link.boundingBox();

        expect(box).not.toBeNull();
        expect(box!.width, `${locale}: ${label}`).toBeGreaterThanOrEqual(44);
        expect(box!.height, `${locale}: ${label}`).toBeGreaterThanOrEqual(44);
        boxes.push(box!);
      }
      expect(boxes[0].y).toBe(boxes[1].y);
      expect(await page.evaluate(() => document.scrollingElement!.scrollWidth)).toBeLessThanOrEqual(
        320
      );
    }
  });
});
