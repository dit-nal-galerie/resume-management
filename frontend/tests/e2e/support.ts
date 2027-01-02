import { Page } from '@playwright/test';

export const DEV_ORIGIN = `http://localhost:${process.env.E2E_PORT ?? '3000'}`;

// Nur API-Abrufe mocken (anderer Origin als der Dev-Server) – niemals die
// Seitennavigation selbst, sonst liefert die Route JSON statt des HTML-Dokuments.
export const apiPath = (path: string) => (url: URL) =>
  url.origin !== DEV_ORIGIN && url.pathname === path;

// Context routes run after page routes, so explicit test-specific page mocks win.
const titlesMockedPages = new WeakSet<Page>();
const mockTitles = async (page: Page) => {
  if (titlesMockedPages.has(page)) return;
  const titles = [
    { id: 0, value: 'profile.title.none', position: 'prefix' },
    { id: 1, value: 'profile.title.profDoctor', position: 'prefix' },
    { id: 2, value: 'profile.title.professor', position: 'prefix' },
    { id: 3, value: 'profile.title.doctor', position: 'prefix' },
    { id: 4, value: 'profile.title.diplIng', position: 'prefix' },
    { id: 5, value: 'profile.title.diplKfm', position: 'prefix' },
    { id: 6, value: 'profile.title.diplJur', position: 'prefix' },
    { id: 7, value: 'profile.title.mag', position: 'prefix' },
    { id: 8, value: 'profile.title.llm', position: 'suffix' },
    { id: 9, value: 'profile.title.mba', position: 'suffix' },
    { id: 10, value: 'profile.title.msc', position: 'suffix' },
    { id: 11, value: 'profile.title.ma', position: 'suffix' },
  ];

  await page.context().route(apiPath('/me/titles'), async (route) => {
    if (route.request().frame().page() !== page) return route.fallback();
    await route.fulfill({ json: titles });
  });
  titlesMockedPages.add(page);
};

// Das React-Query-Devtools-Panel liegt im Dev-Server über dem Formular und
// blockiert Klicks. Nach jedem Navigieren ausblenden.
const hideDevtools = async (page: Page) => {
  await page.addStyleTag({
    content: '.tsqd-parent-container { display: none !important; }',
  });
};

// Speichert vor dem Laden eine Einwilligung, damit das fixierte
// Consent-Banner (S-01) Klicks am Seitenfuß der anderen Tests nicht blockiert.
// Consent-Tests nutzen stattdessen gotoPageFresh().
const seededPages = new WeakSet<Page>();
const seedConsent = async (page: Page) => {
  if (seededPages.has(page)) return;
  await page.addInitScript(() => {
    // A Vite reload or a later document navigation must not undo a server sync
    // or a consent decision made during the test.
    if (!window.sessionStorage.getItem('e2e.consentSeeded')) {
      window.localStorage.setItem(
        'consent.v1',
        JSON.stringify({ necessary: true, analytics: false, ts: Date.now(), version: 1 })
      );
      window.sessionStorage.setItem('e2e.consentSeeded', 'true');
    }
  });
  seededPages.add(page);
};

export const gotoPage = async (page: Page, path: string, waitUntil: 'load' | 'commit' = 'load') => {
  await mockTitles(page);
  await seedConsent(page);
  const response = await page.goto(path, { waitUntil });

  await hideDevtools(page);

  return response;
};

// Wie gotoPage, aber OHNE vorgespeicherte Einwilligung – für Consent-Tests.
export const gotoPageFresh = async (page: Page, path: string) => {
  await mockTitles(page);
  await page.goto(path);
  await hideDevtools(page);
};
