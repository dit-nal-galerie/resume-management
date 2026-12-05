import { test, expect } from '@playwright/test';
import { apiPath, gotoPage } from './support';

// Serverseitige Einwilligung (S-03): eine Zeile in user_consent je Nutzer.
const consentActive = {
  necessary: true,
  analytics: true,
  decidedAt: '2026-12-05 10:00:00',
  withdrawnAt: null,
  version: 1,
};

const unauthorized = (route: import('@playwright/test').Route) =>
  route.fulfill({ status: 401, body: JSON.stringify({ error: 'unauthorized' }) });

test.describe('Einwilligung: Sync & Widerruf (S-03)', () => {
  test('Serverentscheidung gewinnt gegenüber dem localStorage', async ({ page }) => {
    await page.route(apiPath('/meanrede'), unauthorized);
    await page.route(apiPath('/me'), (route) =>
      route.fulfill({
        status: 200,
        body: JSON.stringify({
          loginname: 'demo',
          name: 'Demo User',
          email: 'demo@example.com',
        }),
      })
    );
    await page.route(apiPath('/getAnrede'), (route) =>
      route.fulfill({
        status: 200,
        body: JSON.stringify([
          { id: 0, text: '' },
          { id: 1, text: 'backend.db.salutation.mr' },
        ]),
      })
    );
    await page.route(apiPath('/me/consent'), (route) =>
      route.fulfill({
        status: 200,
        body: JSON.stringify({ success: true, consent: consentActive }),
      })
    );

    // gotoPage säht analytics:false – der Server (analytics:true) muss gewinnen
    await gotoPage(page, '/profile');

    await page.waitForFunction(() => {
      const raw = window.localStorage.getItem('consent.v1');

      return raw !== null && JSON.parse(raw).analytics === true;
    });

    await expect(page.getByTestId('consent-banner')).toBeHidden();
    await expect(page.getByTestId('consent-status')).toHaveText(/Analyse-Cookies sind erlaubt/);
  });

  test('Nach dem Login wird die lokale Entscheidung hochgeladen', async ({ page }) => {
    let loggedIn = false;
    let savedAnalytics: unknown = 'unbekannt';

    await page.route(apiPath('/meanrede'), unauthorized);
    await page.route(apiPath('/login'), async (route) => {
      const body = await route.request().postDataJSON();

      if (body?.loginname === 'demo' && body?.password === 'demo') {
        loggedIn = true;

        return route.fulfill({
          status: 200,
          body: JSON.stringify({ success: true, token: 'jwt-demo' }),
        });
      }

      return route.fulfill({
        status: 401,
        body: JSON.stringify({ success: false, error: 'login.invalidCredentials' }),
      });
    });
    await page.route(apiPath('/me'), (route) =>
      route.fulfill({
        status: 200,
        body: JSON.stringify({
          loginname: 'demo',
          name: 'Demo User',
          email: 'demo@example.com',
        }),
      })
    );
    await page.route(apiPath('/me/consent'), async (route) => {
      // Vor dem Login ist der Nutzer anonym -> 401, keine Sync-Versuche
      if (!loggedIn) {
        return unauthorized(route);
      }

      if (route.request().method() === 'POST') {
        savedAnalytics = route.request().postDataJSON()?.analytics;

        return route.fulfill({
          status: 200,
          body: JSON.stringify({
            success: true,
            consent: { ...consentActive, analytics: savedAnalytics },
          }),
        });
      }

      return route.fulfill({
        status: 200,
        body: JSON.stringify({ success: true, consent: null }),
      });
    });

    await gotoPage(page, '/login');
    await page.getByLabel(/benutzername|loginname/i).fill('demo');
    await page.getByLabel(/^passwort$/i).fill('demo');
    await page.getByRole('button', { name: /anmelden/i }).click();

    await expect(page).toHaveURL(/resumes/);

    // Die lokale Entscheidung (analytics:false aus gotoPage) wandert zum Server
    await expect.poll(() => savedAnalytics).toBe(false);
    await expect(page.getByTestId('consent-banner')).toBeHidden();
  });

  test('Widerruf im Profil zeigt das Cookie-Banner erneut', async ({ page }) => {
    let withdrawCalls = 0;

    await page.route(apiPath('/meanrede'), unauthorized);
    await page.route(apiPath('/me'), (route) =>
      route.fulfill({
        status: 200,
        body: JSON.stringify({
          loginname: 'demo',
          name: 'Demo User',
          email: 'demo@example.com',
        }),
      })
    );
    await page.route(apiPath('/getAnrede'), (route) =>
      route.fulfill({ status: 200, body: JSON.stringify([{ id: 0, text: '' }]) })
    );
    await page.route(apiPath('/me/consent'), (route) =>
      route.fulfill({
        status: 200,
        body: JSON.stringify({ success: true, consent: consentActive }),
      })
    );
    await page.route(apiPath('/me/consent/withdraw'), (route) => {
      withdrawCalls += 1;

      return route.fulfill({
        status: 200,
        body: JSON.stringify({
          success: true,
          consent: {
            ...consentActive,
            analytics: false,
            withdrawnAt: '2026-12-05 12:00:00',
          },
        }),
      });
    });

    await gotoPage(page, '/profile');

    await expect(page.getByTestId('consent-withdraw')).toBeVisible();
    await page.getByTestId('consent-withdraw').click();

    await expect(page.getByTestId('consent-withdraw-success')).toBeVisible();
    await expect(page.getByTestId('consent-banner')).toBeVisible();
    expect(withdrawCalls).toBe(1);

    // Lokal ist die Einwilligung gelöscht
    const stored = await page.evaluate(() => window.localStorage.getItem('consent.v1'));

    expect(stored).toBeNull();
  });

  test('Widerruf auf dem Server -> Banner auch nach dem Neuladen', async ({ page }) => {
    await page.route(apiPath('/meanrede'), unauthorized);
    await page.route(apiPath('/me'), (route) =>
      route.fulfill({
        status: 200,
        body: JSON.stringify({
          loginname: 'demo',
          name: 'Demo User',
          email: 'demo@example.com',
        }),
      })
    );
    await page.route(apiPath('/getAnrede'), (route) =>
      route.fulfill({ status: 200, body: JSON.stringify([{ id: 0, text: '' }]) })
    );
    await page.route(apiPath('/me/consent'), (route) =>
      route.fulfill({
        status: 200,
        body: JSON.stringify({
          success: true,
          consent: {
            ...consentActive,
            analytics: false,
            withdrawnAt: '2026-12-05 12:00:00',
          },
        }),
      })
    );

    // gotoPage säht eine lokale Entscheidung – der widerrufene Serverstand räumt sie auf
    await gotoPage(page, '/profile');

    await expect(page.getByTestId('consent-banner')).toBeVisible();
    const stored = await page.evaluate(() => window.localStorage.getItem('consent.v1'));

    expect(stored).toBeNull();
  });
});
