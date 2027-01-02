import { test, expect } from '@playwright/test';
import { apiPath, gotoPage } from './support';

test.describe('Profil', () => {
  test('Neues Profil anlegen', async ({ page }) => {
    await page.route(apiPath('/me/titles'), (route) =>
      route.fulfill({ json: [{ id: 0, value: 'profile.title.none', position: 'prefix' }] })
    );
    // Anrede-Optionen kommen über /getAnrede, sonst ist das Select leer
    await page.route(apiPath('/getAnrede'), (route) =>
      route.fulfill({
        status: 200,
        body: JSON.stringify([
          { id: 1, text: 'Frau' },
          { id: 2, text: 'Herr' },
        ]),
      })
    );
    await page.route(apiPath('/createOrUpdateUser'), (route) =>
      route.fulfill({ status: 200, body: JSON.stringify({ success: true }) })
    );

    // checkIsNew() verlangt den Parameter isNew=true
    await gotoPage(page, '/profile?isNew=true');

    await page.getByLabel(/^Loginname$/i).fill('max');
    await page.getByLabel(/^Passwort$/i).fill('geheim');
    await page.getByLabel(/^Passwort wiederholen$/i).fill('geheim');
    await page.getByLabel(/^Anrede$/i).selectOption('1');
    await page.getByLabel(/^Name$/i).fill('Max Mustermann');
    await page.getByLabel(/^E-?Mail$/i).fill('max@example.com');
    await page.getByLabel(/^Stadt$/i).fill('Stuttgart');
    await page.getByLabel(/^Straße$/i).fill('Königstraße');
    await page.getByLabel(/^Hausnummer$/i).fill('1');
    await page.getByLabel(/^Postleitzahl$/i).fill('70173');
    await page.getByLabel(/^Telefon$/i).fill('0711 123456');
    await page.getByLabel(/^Mobil/i).fill('0176 111111');

    const save = page.getByRole('button', { name: 'Speichern', exact: true });

    await expect(save.locator('svg[data-icon="check"]')).toHaveAttribute('aria-hidden', 'true');
    await expect(save).toHaveAttribute('type', 'submit');
    await save.press('Enter');

    // Nach dem Anlegen wird nach 3 Sekunden zur Anmeldeseite weitergeleitet
    await expect(page).toHaveURL(/\/login/, { timeout: 10_000 });
  });

  test('Anrede-Feld zeigt keinen Pflichtfeld-Text', async ({ page }) => {
    // Geschützte Seiten benötigen eine gültige Sitzung.
    await page.route(apiPath('/meanrede'), (route) =>
      route.fulfill({ json: { name: 'Demo', anredeText: '' } })
    );

    // Anrede-Optionen inkl. leerer Zeile (id 0) wie in der echten DB
    await page.route(apiPath('/getAnrede'), (route) =>
      route.fulfill({
        status: 200,
        body: JSON.stringify([
          { id: 0, text: '' },
          { id: 1, text: 'backend.db.salutation.mr' },
          { id: 2, text: 'backend.db.salutation.mrs' },
        ]),
      })
    );

    // /me ohne anrede-Feld: der Wert darf nicht verloren gehen,
    // sonst rutscht das Select auf die erste Option ("Pflichtfeld")
    await page.route(apiPath('/me'), (route) =>
      route.fulfill({
        status: 200,
        body: JSON.stringify({
          loginid: 1,
          loginname: 'demo',
          name: 'Demo',
          email: 'demo@example.com',
        }),
      })
    );

    await gotoPage(page, '/profile');

    const anredeSelect = page.getByLabel(/^anrede$/i);

    await expect(anredeSelect).toHaveValue('');
    // Kein Eintrag mit dem Validierungstext - auch nicht als ausgeblendete Option
    await expect(anredeSelect.locator('option', { hasText: 'Pflichtfeld' })).toHaveCount(0);

    // Der Leerzustand ist disabled + hidden -> nur echte Anreden sind wählbar
    const placeholder = anredeSelect.locator('option[value=""]');

    await expect(placeholder).toHaveCount(1);
    await expect(placeholder).toHaveAttribute('disabled', '');
    await expect(placeholder).toHaveAttribute('hidden', '');
    await expect(anredeSelect.locator('option:not([disabled])')).toHaveCount(2);
  });

  test('Zugangsdaten ändern', async ({ page }) => {
    await page.route(apiPath('/me'), (route) =>
      route.fulfill({
        status: 200,
        body: JSON.stringify({
          loginid: 1,
          loginname: 'demo',
          email: 'demo@example.com',
          name: 'Demo',
        }),
      })
    );
    await page.route(apiPath('/changeAccessData'), (route) =>
      route.fulfill({
        status: 200,
        body: JSON.stringify({
          success: true,
          user: { loginname: 'maxi', email: 'max@example.com', name: 'Max' },
        }),
      })
    );

    await gotoPage(page, '/changeaccess');

    await page.getByLabel(/^Benutzername/i).fill('maxi');
    await page.getByLabel(/^E-?Mail/i).fill('max@example.com');
    // Feld "Passwort*" = aktuelles Passwort (immer Pflicht)
    await page.getByLabel(/^Passwort\*?$/i).fill('alt123');

    // Passwort-Wechsel aktivieren, dann erscheinen die Neuen-Passwort-Felder
    await page.getByRole('checkbox', { name: /passwort bearbeiten/i }).check();
    await page.getByLabel(/^Neues Passwort/i).fill('Passw0rt!');
    await page.getByLabel(/^Passwort bestätigen/i).fill('Passw0rt!');

    const save = page.getByRole('button', { name: 'Speichern', exact: true });

    await expect(save.locator('svg[data-icon="check"]')).toHaveAttribute('aria-hidden', 'true');
    await save.press('Space');

    // Erfolg: Alert (von Playwright automatisch geschlossen) + Redirect zur Liste
    await expect(page).toHaveURL(/\/resumes/);
  });

  test('Alle fünf ungültigen Zugangsfelder zeigen einen roten Rahmen', async ({ page }) => {
    test.skip(true, 'mobile E2E: paused until responsive refactor (SCRUM-120)');
    await page.setViewportSize({ width: 375, height: 667 });
    await page.route(apiPath('/me'), (route) => route.fulfill({ json: { loginid: 1 } }));
    await page.route(apiPath('/meanrede'), (route) =>
      route.fulfill({ json: { name: 'Demo', anredeText: '' } })
    );
    await page.route(apiPath('/getResumesWithUsers'), (route) => route.fulfill({ json: [] }));
    await gotoPage(page, '/changeaccess');
    await page.getByRole('checkbox', { name: /passwort bearbeiten/i }).check();
    await page.getByRole('button', { name: /^Speichern$/i }).click();

    const invalidFields = page.locator('input[aria-invalid="true"]');

    await expect(invalidFields).toHaveCount(5);
    for (const field of await invalidFields.all()) {
      await expect(field).toHaveCSS('border-top-color', 'rgb(220, 38, 38)');
    }

    const loginname = page.getByLabel(/^Benutzername/i);

    await loginname.focus();
    await expect(loginname).toHaveCSS('border-top-color', 'rgb(220, 38, 38)');
    await loginname.fill('demo');
    await loginname.blur();
    await expect(loginname).toHaveAttribute('aria-invalid', 'false');
    await expect(loginname).toHaveCSS('border-top-color', 'rgb(209, 213, 219)');
    await expect(invalidFields).toHaveCount(4);

    const back = page.getByRole('button', { name: 'Zurück', exact: true });

    await expect(back.locator('svg[data-icon="angles-left"]')).toHaveAttribute(
      'aria-hidden',
      'true'
    );
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
    await back.press('Enter');
    await expect(page).toHaveURL(/\/resumes$/);
  });
});
