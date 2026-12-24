import { Page } from '@playwright/test';

export const DEV_ORIGIN = `http://localhost:${process.env.E2E_PORT ?? '3000'}`;

// Nur API-Abrufe mocken (anderer Origin als der Dev-Server) – niemals die
// Seitennavigation selbst, sonst liefert die Route JSON statt des HTML-Dokuments.
export const apiPath = (path: string) => (url: URL) =>
  url.origin !== DEV_ORIGIN && url.pathname === path;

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
  await seedConsent(page);
  const response = await page.goto(path, { waitUntil });

  await hideDevtools(page);

  return response;
};

// Wie gotoPage, aber OHNE vorgespeicherte Einwilligung – für Consent-Tests.
export const gotoPageFresh = async (page: Page, path: string) => {
  await page.goto(path);
  await hideDevtools(page);
};
