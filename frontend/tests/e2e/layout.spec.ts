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
      expect(dimensions.footerHeight, route).toBeLessThanOrEqual(60);
    }
  });
}

test('Kopf- und Fußbereich bleiben beim Scrollen am Fensterrand', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 });
  await gotoPage(page, '/privacy');
  await expect(page.getByRole('heading', { level: 1, name: 'Datenschutzerklärung' })).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 500));
  const geometry = await page.evaluate(() => ({
    scrollY: window.scrollY,
    headerTop: document.querySelector('header')!.getBoundingClientRect().top,
    footerBottom: document.querySelector('footer')!.getBoundingClientRect().bottom,
    height: window.innerHeight,
  }));

  expect(geometry.scrollY).toBeGreaterThan(0);
  expect(Math.abs(geometry.headerTop)).toBeLessThanOrEqual(1);
  expect(Math.abs(geometry.footerBottom - geometry.height)).toBeLessThanOrEqual(1);
  await page.getByRole('contentinfo').getByRole('link', { name: 'Impressum' }).click();
  await expect(page).toHaveURL('/impressum');
  await expect(page.getByRole('heading', { level: 1, name: 'Impressum' })).toBeVisible();
});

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
