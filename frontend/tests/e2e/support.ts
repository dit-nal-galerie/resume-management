import { Page } from '@playwright/test';

export const DEV_ORIGIN = 'http://localhost:3000';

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
const seedConsent = async (page: Page) => {
  await page.addInitScript(() => {
    window.localStorage.setItem(
      'consent.v1',
      JSON.stringify({ necessary: true, analytics: false, ts: Date.now(), version: 1 })
    );
  });
};

export const gotoPage = async (page: Page, path: string) => {
  await seedConsent(page);
  await page.goto(path);
  await hideDevtools(page);
};

// Wie gotoPage, aber OHNE vorgespeicherte Einwilligung – für Consent-Tests.
export const gotoPageFresh = async (page: Page, path: string) => {
  await page.goto(path);
  await hideDevtools(page);
};
