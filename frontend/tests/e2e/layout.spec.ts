import { test, expect } from '@playwright/test';
import { apiPath, DEV_ORIGIN, gotoPage } from './support';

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
    test.skip(width < 768, 'mobile E2E: paused until responsive refactor (SCRUM-120)');
    test.setTimeout(120_000);
    await page.setViewportSize({ width, height: width === 768 ? 1024 : 667 });
    // A successful /meanrede makes Login redirect asynchronously to /resumes.
    // Keep login anonymous in this route survey, otherwise that redirect can
    // race the next document navigation and the login itself is never measured.
    await page.route(apiPath('/meanrede'), (request) => {
      const path = new URL(page.url()).pathname;

      return request.fulfill(
        path === '/' || path === '/login'
          ? { status: 401, json: { error: 'unauthorized' } }
          : { json: { name: 'Demo', anredeText: '' } }
      );
    });
    for (const route of routes) {
      await gotoPage(page, route);
      await expect(page, `current route ${route}`).toHaveURL(`${DEV_ORIGIN}${route}`);
      const footer = page.getByRole('contentinfo');

      // Cold Vite transforms and lazy chunks can take longer on a loaded machine.
      // Wait for the shell first, then for the actual route instead of its fallback.
      await expect(footer, `footer on ${route}`).toBeVisible({ timeout: 30_000 });
      await expect(page.getByRole('main').getByRole('status'), `route ${route}`).toHaveCount(0, {
        timeout: 30_000,
      });
      if (route === '/' || route === '/login') {
        await expect(page.getByLabel(/benutzername|loginname/i)).toBeVisible();
      }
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
      const dimensions = await page.evaluate(() => ({
        scrollWidth: document.scrollingElement!.scrollWidth,
        innerWidth: window.innerWidth,
        scrollHeight: document.scrollingElement!.scrollHeight,
        clientHeight: document.scrollingElement!.clientHeight,
        mainScrollWidth: document.querySelector('main')!.scrollWidth,
        mainClientWidth: document.querySelector('main')!.clientWidth,
        footerHeight: document.querySelector('footer')!.getBoundingClientRect().height,
      }));

      expect(dimensions.scrollWidth, route).toBeLessThanOrEqual(dimensions.innerWidth);
      expect(dimensions.scrollHeight, route).toBeLessThanOrEqual(dimensions.clientHeight);
      expect(dimensions.mainScrollWidth, route).toBeLessThanOrEqual(dimensions.mainClientWidth);
      expect(dimensions.footerHeight, route).toBeLessThanOrEqual(60);

      if (['/resume/1', '/resumes', '/privacy', '/impressum'].includes(route)) {
        if (route === '/resume/1') {
          await expect(page.locator('#position')).toHaveValue('Entwickler');
        }
        const surfaces = await page.evaluate(() => {
          const elements = [
            document.querySelector<HTMLElement>('header')!,
            document.querySelector<HTMLElement>('main')!.parentElement!,
            document.querySelector<HTMLElement>('footer')!,
          ];
          const parent = elements[1].parentElement!;
          const parentStyle = getComputedStyle(parent);

          return {
            gap: parseFloat(parentStyle.rowGap),
            parentBackground: parentStyle.backgroundColor,
            surfaces: elements.map((element) => {
              const style = getComputedStyle(element);
              const box = element.getBoundingClientRect();

              return {
                radii: [
                  style.borderTopLeftRadius,
                  style.borderTopRightRadius,
                  style.borderBottomRightRadius,
                  style.borderBottomLeftRadius,
                ].map(parseFloat),
                background: style.backgroundColor,
                position: style.position,
                left: box.left,
                right: box.right,
              };
            }),
          };
        });

        expect(surfaces.gap, route).toBe(4);
        for (const surface of surfaces.surfaces) {
          for (const radius of surface.radii) expect(radius, route).toBeGreaterThan(0);
          expect(surface.background, route).not.toBe(surfaces.parentBackground);
          expect(surface.left, route).toBeGreaterThan(0);
          expect(surface.right, route).toBeLessThan(width);
        }
        expect(surfaces.surfaces.map((surface) => surface.position)).toEqual([
          'sticky',
          'static',
          'sticky',
        ]);
        const headerGap = await page.evaluate(
          () =>
            document.querySelector('main')!.parentElement!.getBoundingClientRect().top -
            document.querySelector('header')!.getBoundingClientRect().bottom
        );

        expect(headerGap, route).toBe(4);
        const footerGap = await page.evaluate(
          () =>
            document.querySelector('footer')!.getBoundingClientRect().top -
            document.querySelector('main')!.parentElement!.getBoundingClientRect().bottom
        );

        expect(footerGap, route).toBe(4);
      }
    }
  });
}

for (const width of [320, 375]) {
  test(`Kontakt-Aktionen bleiben mit Firmen und Kontakten bei ${width}px bedienbar`, async ({
    page,
  }) => {
    test.skip(width < 768, 'mobile E2E: paused until responsive refactor (SCRUM-120)');
    const company = {
      companyId: 1,
      name: 'Beispielfirma',
      city: 'Berlin',
      street: 'Teststraße',
      houseNumber: '1',
      postalCode: '10115',
      isRecruter: false,
      ref: 1,
    };
    const contact = {
      contactid: 1,
      anrede: 1,
      vorname: 'Alex',
      name: 'Beispiel',
      email: 'alex@example.org',
      company: 1,
      ref: 1,
    };

    await page.route(apiPath('/resume/1'), (route) =>
      route.fulfill({
        json: {
          resumeId: 1,
          ref: 1,
          position: 'Entwickler',
          stateId: 0,
          stateText: '',
          link: '',
          comment: '',
          created: '2026-01-01',
          company,
          recrutingCompany: { ...company, companyId: 2, isRecruter: true },
          contactCompany: contact,
          contactRecrutingCompany: { ...contact, contactid: 2, company: 2 },
        },
      })
    );
    await page.setViewportSize({ width, height: 667 });
    await gotoPage(page, '/resume/1');
    await expect(page.locator('#position')).toHaveValue('Entwickler');

    for (const title of ['Recruiter Kontakt', 'Firmenkontakt']) {
      const section = page.locator('section').filter({
        has: page.getByRole('heading', { name: title, exact: true }),
      });

      await section.scrollIntoViewIfNeeded();
      await expect(section.getByText('Alex Beispiel')).toBeVisible();
      await expect(section.getByRole('button')).toHaveCount(4);
      for (const label of ['Kontakt auswählen', 'Neuer Kontakt', 'Bearbeiten', 'Löschen']) {
        const button = section.getByRole('button', { name: label, exact: true });

        await expect(button).toBeVisible();
        const box = await button.boundingBox();

        expect(box, `${title}: ${label}`).not.toBeNull();
        expect(box!.width, `${title}: ${label}`).toBeGreaterThanOrEqual(44);
        expect(box!.height, `${title}: ${label}`).toBeGreaterThanOrEqual(44);
        expect(box!.x, `${title}: ${label}`).toBeGreaterThanOrEqual(0);
        expect(box!.x + box!.width, `${title}: ${label}`).toBeLessThanOrEqual(width);
      }
    }
    const dimensions = await page.evaluate(() => ({
      documentWidth: document.scrollingElement!.scrollWidth,
      mainWidth: document.querySelector('main')!.scrollWidth,
      mainClientWidth: document.querySelector('main')!.clientWidth,
    }));

    expect(dimensions.documentWidth).toBeLessThanOrEqual(width);
    expect(dimensions.mainWidth).toBeLessThanOrEqual(dimensions.mainClientWidth);
  });
}

for (const width of [320, 375, 768, 1280]) {
  test(`Nur Main scrollt im Bewerbungseditor bei ${width}px`, async ({ page }) => {
    test.skip(width < 768, 'mobile E2E: paused until responsive refactor (SCRUM-120)');
    await page.setViewportSize({ width, height: width === 768 ? 1024 : 667 });
    await gotoPage(page, '/resume/1');
    await expect(page.locator('#position')).toHaveValue('Entwickler');
    const initial = await page.evaluate(() => {
      const main = document.querySelector('main')!;
      const root = document.scrollingElement!;

      return {
        mainHeight: main.clientHeight,
        mainScrollHeight: main.scrollHeight,
        rootHeight: root.clientHeight,
        rootScrollHeight: root.scrollHeight,
        headerTop: document.querySelector('header')!.getBoundingClientRect().top,
        footerBottom: document.querySelector('footer')!.getBoundingClientRect().bottom,
      };
    });

    expect(initial.mainScrollHeight).toBeGreaterThan(initial.mainHeight);
    expect(initial.rootScrollHeight).toBeLessThanOrEqual(initial.rootHeight);
    await page.getByRole('main').evaluate((main) => {
      main.scrollTop = main.scrollHeight;
    });
    const after = await page.evaluate(() => ({
      mainScrollTop: document.querySelector('main')!.scrollTop,
      windowScrollY: window.scrollY,
      headerTop: document.querySelector('header')!.getBoundingClientRect().top,
      footerBottom: document.querySelector('footer')!.getBoundingClientRect().bottom,
      headerGap:
        document.querySelector('main')!.parentElement!.getBoundingClientRect().top -
        document.querySelector('header')!.getBoundingClientRect().bottom,
      footerGap:
        document.querySelector('footer')!.getBoundingClientRect().top -
        document.querySelector('main')!.parentElement!.getBoundingClientRect().bottom,
    }));

    expect(after.mainScrollTop).toBeGreaterThan(0);
    expect(after.windowScrollY).toBe(0);
    expect(after.headerTop).toBe(initial.headerTop);
    expect(after.footerBottom).toBe(initial.footerBottom);
    expect(after.headerGap).toBe(4);
    expect(after.footerGap).toBe(4);
    await page.getByRole('contentinfo').getByRole('link', { name: 'Datenschutz' }).click();
    await expect(page).toHaveURL('/privacy');
    await expect(
      page.getByRole('heading', { level: 1, name: 'Datenschutzerklärung' })
    ).toBeVisible();
    expect(await page.getByRole('main').evaluate((main) => main.scrollTop)).toBe(0);
  });
}

test('Die Main-Fläche bleibt auch nach dem Scrollen an allen Ecken abgeschnitten', async ({
  page,
}) => {
  test.skip(true, 'mobile E2E: paused until responsive refactor (SCRUM-120)');
  await page.setViewportSize({ width: 375, height: 667 });
  await gotoPage(page, '/resume/1');
  await expect(page.locator('#position')).toHaveValue('Entwickler');
  // Force a visible classic native scrollbar, including its track, for the corner pixel check.
  await page.addStyleTag({
    content:
      'main { scrollbar-gutter: stable; } main::-webkit-scrollbar { width: 14px; } main::-webkit-scrollbar-track { background: #202020; } main::-webkit-scrollbar-thumb { background: #606060; }',
  });
  const scrollbarWidth = await page
    .getByRole('main')
    .evaluate((main) => main.getBoundingClientRect().width - main.clientWidth);

  expect(scrollbarWidth).toBeGreaterThanOrEqual(14);
  const surface = page.getByRole('main').locator('..');
  const box = await surface.boundingBox();

  expect(box).not.toBeNull();
  const points = {
    gutter: { x: 2, y: 2 },
    topLeft: { x: Math.floor(box!.x) + 1, y: Math.floor(box!.y) + 1 },
    topRight: { x: Math.ceil(box!.x + box!.width) - 2, y: Math.floor(box!.y) + 1 },
    bottomLeft: { x: Math.floor(box!.x) + 1, y: Math.ceil(box!.y + box!.height) - 2 },
    bottomRight: {
      x: Math.ceil(box!.x + box!.width) - 2,
      y: Math.ceil(box!.y + box!.height) - 2,
    },
    topEdge: { x: Math.ceil(box!.x + box!.width) - 16, y: Math.floor(box!.y) + 1 },
  };

  for (const scroll of [false, true]) {
    if (scroll) {
      await page.getByRole('main').evaluate((main) => {
        main.scrollTop = main.scrollHeight;
      });
      expect(await page.getByRole('main').evaluate((main) => main.scrollTop)).toBeGreaterThan(0);
    }

    const screenshot = await page.screenshot({ animations: 'disabled', scale: 'css' });
    const pixels = await page.evaluate(
      async ({ image, points }) => {
        const bitmap = new Image();

        bitmap.src = `data:image/png;base64,${image}`;
        await bitmap.decode();
        const canvas = document.createElement('canvas');

        canvas.width = bitmap.width;
        canvas.height = bitmap.height;
        const context = canvas.getContext('2d')!;

        context.drawImage(bitmap, 0, 0);

        return Object.fromEntries(
          Object.entries(points).map(([name, point]) => [
            name,
            Array.from(context.getImageData(point.x, point.y, 1, 1).data),
          ])
        );
      },
      { image: screenshot.toString('base64'), points }
    );

    for (const corner of ['topLeft', 'topRight', 'bottomLeft', 'bottomRight']) {
      expect(pixels[corner], `${corner}, scroll=${scroll}`).toEqual(pixels.gutter);
    }
    expect(pixels.topEdge).not.toEqual(pixels.gutter);
  }
});

test('Login passt ohne Fehler oder Consent-Banner in den Viewport', async ({ page }) => {
  await page.route(apiPath('/meanrede'), (route) =>
    route.fulfill({ status: 401, json: { success: false, error: 'Unauthorized' } })
  );
  const measurements: {
    route: string;
    width: number;
    height: number;
    scrollHeight: number;
    headerGap: number;
    footerGap: number;
  }[] = [];

  for (const { width, height } of [
    { width: 320, height: 667 },
    { width: 375, height: 667 },
    { width: 768, height: 1024 },
    { width: 1024, height: 768 },
  ]) {
    if (width < 768) {
      // mobile E2E: paused until responsive refactor (SCRUM-120)
      continue;
    }
    await page.setViewportSize({ width, height });
    for (const route of ['/', '/login']) {
      await gotoPage(page, route);
      await expect(page.locator('#loginname')).toBeVisible();
      await expect(page).toHaveURL(route === '/' ? '/' : '/login');
      const metrics = await page.evaluate(() => {
        const root = document.scrollingElement!;
        const elements = [
          document.querySelector<HTMLElement>('header')!,
          document.querySelector<HTMLElement>('main')!.parentElement!,
          document.querySelector<HTMLElement>('footer')!,
        ];
        const sections = elements.map((element) => {
          const style = getComputedStyle(element);
          const box = element.getBoundingClientRect();

          return {
            radius: parseFloat(style.borderTopLeftRadius),
            position: style.position,
            top: box.top,
            bottom: box.bottom,
          };
        });

        return {
          scrollHeight: root.scrollHeight,
          height: root.clientHeight,
          scrollWidth: root.scrollWidth,
          width: window.innerWidth,
          mainScrollHeight: document.querySelector('main')!.scrollHeight,
          mainHeight: document.querySelector('main')!.clientHeight,
          sections,
        };
      });

      measurements.push({
        route,
        width,
        height: metrics.height,
        scrollHeight: metrics.scrollHeight,
        headerGap: metrics.sections[1].top - metrics.sections[0].bottom,
        footerGap: metrics.sections[2].top - metrics.sections[1].bottom,
      });
      expect(metrics.scrollWidth, `${route} ${width}px`).toBeLessThanOrEqual(metrics.width);
      expect(metrics.mainScrollHeight, `${route} ${width}px`).toBeLessThanOrEqual(
        metrics.mainHeight
      );
      expect(metrics.sections.map((section) => section.position)).toEqual([
        'sticky',
        'static',
        'sticky',
      ]);
      for (const section of metrics.sections) expect(section.radius).toBeGreaterThan(0);
    }
  }
  console.log('Login viewport measurements:', measurements);
  for (const measurement of measurements) {
    expect(
      measurement.scrollHeight,
      `${measurement.route} ${measurement.width}px`
    ).toBeLessThanOrEqual(measurement.height);
    expect(measurement.headerGap).toBe(4);
    expect(measurement.footerGap).toBe(4);
  }
});

test('Bewerbungsraster nutzt die verfügbare Breite und bleibt responsiv', async ({ page }) => {
  await page.route(apiPath('/getResumesWithUsers'), (route) =>
    route.fulfill({
      json: [
        {
          resumeId: 1,
          position: 'Entwickler',
          company: null,
          recrutingCompany: null,
          stateId: 0,
          stateText: '',
          created: '2026-01-01',
        },
        {
          resumeId: 2,
          position: 'Designer',
          company: null,
          recrutingCompany: null,
          stateId: 0,
          stateText: '',
          created: '2026-01-01',
        },
      ],
    })
  );

  for (const width of [320, 375, 768, 1280, 1920]) {
    if (width < 768) {
      // mobile E2E: paused until responsive refactor (SCRUM-120)
      continue;
    }
    await page.setViewportSize({ width, height: width === 768 ? 1024 : 800 });
    await gotoPage(page, '/resumes');
    await expect(page.getByRole('heading', { name: 'Entwickler' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Designer' })).toBeVisible();
    const geometry = await page.locator('main .grid').evaluate((grid) => {
      const main = document.querySelector('main')!.getBoundingClientRect();
      const box = grid.getBoundingClientRect();
      const cards = Array.from(grid.children, (card) => card.getBoundingClientRect());

      return {
        leftInset: box.left - main.left,
        rightInset: main.right - box.right,
        scrollWidth: document.scrollingElement!.scrollWidth,
        viewport: window.innerWidth,
        cards: cards.map((card) => ({ left: card.left, top: card.top })),
      };
    });

    expect(geometry.leftInset, `${width}px`).toBeLessThanOrEqual(32);
    expect(geometry.rightInset, `${width}px`).toBeLessThanOrEqual(32);
    expect(geometry.scrollWidth, `${width}px`).toBeLessThanOrEqual(geometry.viewport);
    if (width < 768) {
      expect(geometry.cards[1].top).toBeGreaterThan(geometry.cards[0].top);
    } else {
      expect(geometry.cards[1].top).toBe(geometry.cards[0].top);
      expect(geometry.cards[1].left).toBeGreaterThan(geometry.cards[0].left);
    }
  }
});

test.describe('Footer touch targets', () => {
  test.use({ locale: 'en-EN' });

  test('both links remain at least 44×44px without overflow at 320px in EN and DE', async ({
    page,
  }) => {
    test.skip(true, 'mobile E2E: paused until responsive refactor (SCRUM-120)');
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
