import { test, expect, type Locator } from '@playwright/test';
import { apiPath, gotoPage } from './support';

const getControlSurfaceStyles = (locator: Locator) =>
  locator.evaluate((element) => {
    const style = window.getComputedStyle(element);

    return {
      backgroundColor: style.backgroundColor,
      borderWidths: [
        style.borderTopWidth,
        style.borderRightWidth,
        style.borderBottomWidth,
        style.borderLeftWidth,
      ],
      borderStyles: [
        style.borderTopStyle,
        style.borderRightStyle,
        style.borderBottomStyle,
        style.borderLeftStyle,
      ],
      borderColors: [
        style.borderTopColor,
        style.borderRightColor,
        style.borderBottomColor,
        style.borderLeftColor,
      ],
      borderRadius: style.borderRadius,
      fontFamily: style.fontFamily,
      fontSize: style.fontSize,
      fontWeight: style.fontWeight,
      lineHeight: style.lineHeight,
    };
  });

test.describe('Resume anlegen & editieren', () => {
  test.beforeEach(async ({ page }) => {
    await page.route(apiPath('/me'), (r) =>
      r.fulfill({
        json: { loginid: 1, loginname: 'demo', name: 'Demo', email: 'demo@example.com' },
      })
    );
    await page.route(apiPath('/meanrede'), (r) =>
      r.fulfill({ json: { name: 'Demo', anredeText: '' } })
    );
    await page.route(apiPath('/me/consent'), (r) =>
      r.fulfill({ json: { success: true, consent: null } })
    );
    await page.route(apiPath('/getStates'), (r) =>
      r.fulfill({
        status: 200,
        body: JSON.stringify([
          { stateid: 1, text: 'Eingetragen' },
          { stateid: 2, text: 'Gesendet' },
        ]),
      })
    );
    await page.route(apiPath('/companies'), (r) =>
      r.fulfill({ status: 200, body: JSON.stringify([]) })
    );
    await page.route(apiPath('/contacts'), (r) =>
      r.fulfill({ status: 200, body: JSON.stringify([]) })
    );
    await page.route(apiPath('/updateOrCreateResume'), (r) =>
      r.fulfill({ status: 200, body: JSON.stringify({ resumeId: 123 }) })
    );
  });

  test('Neues Resume inkl. neuer Firma & neuem Kontakt', async ({ page }) => {
    await gotoPage(page, '/resume/0');

    await page.getByLabel(/^Position$/i).fill('Frontend Entwickler');
    // Zweites #status-Element gibt es nicht – der Sprachumschalter heißt anders
    await page.locator('#status').selectOption({ label: 'Eingetragen' });
    await page.getByLabel(/^Link$/i).fill('https://example.com/jobs/123');
    await page.getByLabel(/^Kommentar$/i).fill('Klingt spannend');

    // Es gibt zwei Firmen-Sektionen ("Recruiter" und "Firma") – gezielt die
    // "Firma"-Sektion nehmen, sonst ist der Button-locator nicht eindeutig.
    const companySection = page
      .locator('section')
      .filter({ has: page.getByRole('heading', { name: 'Firma', exact: true }) });

    await companySection.getByRole('button', { name: /neue firma/i }).click();

    // Modal "Neues Unternehmen" (Speichern nur innerhalb des Modals, weil
    // hinter dem Overlay ebenfalls ein "Speichern"-Button liegt)
    const companyModal = page.locator('div.fixed.inset-0');

    await companyModal.getByLabel(/^Name$/i).fill('Neue GmbH');
    await companyModal.getByLabel(/^Stadt$/i).fill('Stuttgart');
    await companyModal.getByLabel(/^Straße$/i).fill('Königstraße');
    await companyModal.getByLabel(/^Hausnummer$/i).fill('1');
    const saveCompany = companyModal.getByRole('button', { name: 'Speichern', exact: true });

    await expect(saveCompany.locator('svg[data-icon="check"]')).toHaveAttribute(
      'aria-hidden',
      'true'
    );
    await saveCompany.press('Enter');
    await expect(companySection.getByText('Neue GmbH')).toBeVisible();

    // Kontakt-Buttons erscheinen erst, wenn eine Firma gesetzt ist
    const contactSection = page
      .locator('section')
      .filter({ has: page.getByRole('heading', { name: 'Firmenkontakt', exact: true }) });

    await contactSection.getByRole('button', { name: /neuer kontakt/i }).click();

    const contactModal = page.locator('div.fixed.inset-0');

    await contactModal.getByLabel(/^Name$/i).fill('Frau Beispiel');
    await contactModal.getByLabel(/^E-?Mail$/i).fill('frau@example.com');
    const saveContact = contactModal.getByRole('button', { name: 'Speichern', exact: true });

    await expect(saveContact.locator('svg[data-icon="check"]')).toHaveAttribute(
      'aria-hidden',
      'true'
    );
    await saveContact.press('Space');

    // Modal schließt sich wieder (lokaler Speicher der App)
    await expect(contactModal).toBeHidden();

    // Resume speichern: Erfolgs-Alert (auto-dismiss) + Redirect zur Liste
    await page.getByRole('button', { name: /^Speichern$/i }).click();
    await expect(page).toHaveURL(/\/resumes/);
  });

  test('Profilkonflikt blockiert Speichern und verweist auf Support', async ({ page }) => {
    test.skip(true, 'mobile E2E: paused until responsive refactor (SCRUM-120)');
    await page.setViewportSize({ width: 375, height: 667 });
    await page.route(apiPath('/updateOrCreateResume'), (route) =>
      route.fulfill({
        status: 409,
        json: { success: false, error: 'backend.error.conflict.ambiguousProfile' },
      })
    );
    await gotoPage(page, '/resume/0');
    await page.getByLabel(/^Position$/i).fill('Frontend');
    await page.getByRole('button', { name: /^Speichern$/i }).click();
    await expect(page.getByText(/Diese Aktion ist.*gesperrt.*Support/)).toBeVisible();
    await expect(page).toHaveURL(/\/resume\/0/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true
    );
  });

  test('Historie: Wiederholen wartet auf laufende Statusänderung', async ({ page }) => {
    const resume = {
      resumeId: 123,
      position: 'Frontend',
      stateId: 1,
      stateText: 'Eingetragen',
      created: '',
    };
    let historyReads = 0;
    let allowHistory = false;
    let release!: () => void;
    const pending = new Promise<void>((resolve) => {
      release = resolve;
    });

    await page.route(apiPath('/getResumesWithUsers'), (route) => route.fulfill({ json: [resume] }));
    await page.route(apiPath('/resume/123/history'), (route) => {
      historyReads += 1;

      return allowHistory
        ? route.fulfill({ json: [{ status: 'Gesendet', date: '2026-01-02' }] })
        : route.fulfill({ status: 500, json: { error: 'api.error.server' } });
    });
    await page.route(apiPath('/getHistoryByResumeId'), (route) => route.fulfill({ status: 404 }));
    await page.route(apiPath('/changeResumeStatus'), async (route) => {
      await pending;
      await route.fulfill({
        status: 400,
        json: { error: 'backend.error.validation.invalidState' },
      });
    });
    await gotoPage(page, '/resumes');
    await page.getByRole('button', { name: 'Historie', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Frontend' });
    const retry = dialog.getByRole('button', { name: /erneut versuchen/i });

    await expect(retry).toBeEnabled();
    const readsBeforeMutation = historyReads;

    await dialog.getByRole('combobox').selectOption('2');
    await dialog.getByRole('button', { name: 'Bewerbung bearbeiten' }).click();
    await expect(retry).toBeDisabled();
    expect(historyReads).toBe(readsBeforeMutation);
    const alertEvent = page.waitForEvent('dialog');

    release();
    const alert = await alertEvent;

    await alert.accept();
    await expect(retry).toBeEnabled();
    allowHistory = true;
    await retry.click();
    await expect(dialog.getByRole('cell', { name: 'Gesendet' })).toBeVisible();
    expect(historyReads).toBe(readsBeforeMutation + 1);
  });

  for (const mode of ['edit', 'status', 'history'] as const) {
    test(`${mode}: doppelte Aktionen senden nur eine Anfrage`, async ({ page }) => {
      const resume = {
        resumeId: 123,
        ref: 0,
        position: 'Frontend',
        stateId: 1,
        stateText: 'Eingetragen',
        link: '',
        comment: '',
        created: '',
        company: null,
        recrutingCompany: null,
        contactCompany: null,
        contactRecrutingCompany: null,
      };
      let requests = 0;
      let release!: () => void;
      const delay = new Promise<void>((resolve) => {
        release = resolve;
      });

      await page.route(apiPath('/getResumesWithUsers'), (route) =>
        route.fulfill({ json: [resume] })
      );
      await page.route(apiPath('/resume/123'), (route) => route.fulfill({ json: resume }));
      await page.route(apiPath('/resume/123/history'), (route) => route.fulfill({ json: [] }));
      await page.route(
        apiPath(mode === 'edit' ? '/updateOrCreateResume' : '/changeResumeStatus'),
        async (route) => {
          requests += 1;
          await delay;
          await route.fulfill({
            status: 400,
            json: { success: false, error: 'backend.error.validation.invalidState' },
          });
        }
      );
      await gotoPage(page, mode === 'edit' ? '/resume/123' : '/resumes');
      if (mode !== 'edit') {
        await page
          .getByRole('button', {
            name: mode === 'status' ? 'Status ändern' : 'Historie',
            exact: true,
          })
          .click();
      }
      const surface =
        mode === 'edit' ? page.locator('main') : page.getByRole('dialog', { name: 'Frontend' });

      await surface.locator('#status').selectOption('2');
      const save = surface.getByRole('button', {
        name:
          mode === 'edit'
            ? 'Speichern'
            : mode === 'status'
              ? 'Status ändern'
              : 'Bewerbung bearbeiten',
        exact: true,
      });

      await save.evaluate((button: HTMLButtonElement) => {
        button.click();
        button.click();
      });
      const pending = surface.getByRole('button', { name: 'Speichern…' });

      await expect(pending).toBeDisabled();
      await expect(pending).toHaveAttribute('aria-busy', 'true');
      await expect(surface.locator('#status')).toBeDisabled();
      if (mode === 'edit') {
        await expect(surface.getByLabel(/^Position$/i)).toBeDisabled();
        await expect(surface.getByLabel(/^Kommentar$/i)).toBeDisabled();
      } else {
        await expect(surface.getByRole('textbox')).toBeDisabled();
      }
      await expect.poll(() => requests).toBe(1);
      if (mode === 'edit') {
        release();
        await expect(surface.getByRole('alert')).toBeVisible();
      } else {
        const alertEvent = page.waitForEvent('dialog');

        release();
        const alert = await alertEvent;

        await alert.accept();
      }
      expect(requests).toBe(1);
    });
  }

  for (const mode of ['status', 'history'] as const) {
    test(`${mode}: после конфликта нужен явный reload или свежий список`, async ({ page }) => {
      const resume = {
        resumeId: 123,
        position: 'Frontend',
        stateId: 1,
        stateText: 'Eingetragen',
        created: '',
      };
      const requests: Array<{ expectedStateId: number; stateId: number }> = [];
      let actualState = 2;
      let conflictTriggered = false;

      await page.route(apiPath('/getResumesWithUsers'), (route) => {
        return route.fulfill({
          json: [{ ...resume, stateId: conflictTriggered ? actualState : 1 }],
        });
      });
      await page.route(apiPath('/resume/123/history'), (route) => route.fulfill({ json: [] }));
      await page.route(apiPath('/changeResumeStatus'), (route) => {
        const payload = route.request().postDataJSON() as {
          expectedStateId: number;
          stateId: number;
        };

        requests.push(payload);
        if (payload.expectedStateId !== actualState) {
          conflictTriggered = true;

          return route.fulfill({
            status: 409,
            json: { success: false, error: 'backend.error.conflict.statusChanged' },
          });
        }
        actualState = payload.stateId;

        return route.fulfill({ json: { success: true, stateId: actualState } });
      });
      await gotoPage(page, '/resumes');
      await page
        .getByRole('button', {
          name: mode === 'status' ? 'Status ändern' : 'Historie',
          exact: true,
        })
        .click();
      const dialog = page.getByRole('dialog', { name: 'Frontend' });

      await dialog.getByRole('combobox').selectOption('2');
      const submit = dialog.getByRole('button', {
        name: mode === 'status' ? 'Status ändern' : 'Bewerbung bearbeiten',
        exact: true,
      });

      await submit.click();
      await expect(dialog.getByRole('alert')).toContainText(/Status.*geändert.*aktualisieren/);
      await expect(submit).toBeDisabled();
      await expect(dialog.getByRole('combobox')).toHaveValue('2');
      const confirmEvent = page.waitForEvent('dialog');
      const reload = dialog.getByRole('button', { name: 'Aktuelle Bewerbung neu laden' }).click();
      const confirm = await confirmEvent;

      expect(confirm.message()).toMatch(/nicht gespeicherten Eingaben verloren/);
      await confirm.dismiss();
      await reload;
      expect(requests).toHaveLength(1);
      await dialog.getByRole('button', { name: 'Abbrechen' }).click();
      await page
        .getByRole('button', {
          name: mode === 'status' ? 'Status ändern' : 'Historie',
          exact: true,
        })
        .click();
      await expect(dialog.getByRole('combobox')).toHaveValue('2');
      await dialog.getByRole('combobox').selectOption('1');
      await dialog
        .getByRole('button', {
          name: mode === 'status' ? 'Status ändern' : 'Bewerbung bearbeiten',
          exact: true,
        })
        .click();
      await expect.poll(() => requests.length).toBe(2);
      expect(requests[0]).toMatchObject({ expectedStateId: 1, stateId: 2 });
      expect(requests[1]).toMatchObject({ expectedStateId: 2, stateId: 1 });
      expect(actualState).toBe(1);
    });
  }

  for (const mode of ['edit', 'status', 'history'] as const) {
    test(`${mode}: inkonsistenter Verlauf verweist auf Support und erhält Eingaben`, async ({
      page,
    }) => {
      const resume = {
        resumeId: 123,
        ref: 0,
        position: 'Frontend',
        stateId: 1,
        stateText: 'Eingetragen',
        link: '',
        comment: '',
        created: '',
        company: null,
        recrutingCompany: null,
        contactCompany: null,
        contactRecrutingCompany: null,
      };
      let requests = 0;

      const viewport =
        mode === 'history' ? { width: 768, height: 1024 } : { width: 375, height: 667 };

      test.skip(viewport.width < 768, 'mobile E2E: paused until responsive refactor (SCRUM-120)');
      await page.setViewportSize(viewport);
      await page.route(apiPath('/getResumesWithUsers'), (route) =>
        route.fulfill({ json: [resume] })
      );
      await page.route(apiPath('/resume/123'), (route) => route.fulfill({ json: resume }));
      await page.route(apiPath('/resume/123/history'), (route) => route.fulfill({ json: [] }));
      await page.route(
        apiPath(mode === 'edit' ? '/updateOrCreateResume' : '/changeResumeStatus'),
        (route) => {
          requests += 1;

          return route.fulfill({
            status: 409,
            json: { success: false, error: 'backend.error.conflict.statusOutOfSync' },
          });
        }
      );
      await gotoPage(page, mode === 'edit' ? '/resume/123' : '/resumes');
      if (mode === 'edit') {
        await page.getByLabel(/^Position$/i).fill('Senior Frontend');
        await page.locator('#status').selectOption('2');
        await page.getByRole('button', { name: /^Speichern$/i }).click();
        await expect(page.getByRole('alert')).toContainText(
          /Status.*Verlauf.*nicht überein.*Support/i
        );
        await expect(page.getByLabel(/^Position$/i)).toHaveValue('Senior Frontend');
        await expect(page.locator('#status')).toHaveValue('2');
      } else {
        await page
          .getByRole('button', {
            name: mode === 'status' ? 'Status ändern' : 'Historie',
            exact: true,
          })
          .click();
        const dialog = page.getByRole('dialog', { name: 'Frontend' });

        await dialog.getByRole('combobox').selectOption('2');
        const alertEvent = page.waitForEvent('dialog');
        const submit = dialog
          .getByRole('button', {
            name: mode === 'status' ? 'Status ändern' : 'Bewerbung bearbeiten',
            exact: true,
          })
          .click();
        const alert = await alertEvent;

        expect(alert.message()).toMatch(/Status.*Verlauf.*nicht überein.*Support/i);
        await alert.accept();
        await submit;
        await expect(dialog).toBeVisible();
        await expect(dialog.getByRole('combobox')).toHaveValue('2');
      }
      expect(requests).toBe(1);
      expect(await page.evaluate(() => document.scrollingElement!.scrollWidth <= innerWidth)).toBe(
        true
      );
    });
  }

  for (const mode of ['unchanged', 'changed'] as const) {
    test(`Bearbeitung: ${mode} Status mit Baseline`, async ({ page }) => {
      const resume = {
        resumeId: 123,
        ref: 0,
        position: 'Frontend',
        stateId: 1,
        stateText: 'Eingetragen',
        link: '',
        comment: '',
        created: '',
        company: null,
        recrutingCompany: null,
        contactCompany: null,
        contactRecrutingCompany: null,
      };
      const payloads: Array<Record<string, unknown>> = [];

      const viewport =
        mode === 'unchanged' ? { width: 375, height: 667 } : { width: 768, height: 1024 };

      test.skip(viewport.width < 768, 'mobile E2E: paused until responsive refactor (SCRUM-120)');
      await page.setViewportSize(viewport);
      await page.route(apiPath('/resume/123'), (route) => route.fulfill({ json: resume }));
      await page.route(apiPath('/updateOrCreateResume'), (route) => {
        payloads.push(route.request().postDataJSON() as Record<string, unknown>);

        return mode === 'changed'
          ? route.fulfill({
              status: 409,
              json: { success: false, error: 'backend.error.conflict.statusChanged' },
            })
          : route.fulfill({ json: { success: true, resumeId: 123 } });
      });
      await gotoPage(page, '/resume/123');
      await expect(page.getByLabel(/^Position$/i)).toHaveValue('Frontend');
      await page.getByLabel(/^Position$/i).fill('Senior Frontend');
      if (mode === 'changed') {
        await page.locator('#status').selectOption('2');
      }
      await page.getByRole('button', { name: /^Speichern$/i }).click();
      if (mode === 'changed') {
        await expect(page.getByRole('alert')).toContainText(/aktualisieren.*Bewerbung.*prüfen/);
        await expect(page).toHaveURL(/\/resume\/123$/);
        await expect(page.getByLabel(/^Position$/i)).toHaveValue('Senior Frontend');
        await expect(page.getByRole('button', { name: /^Speichern$/i })).toBeDisabled();
        const confirmEvent = page.waitForEvent('dialog');
        const reload = page.getByRole('button', { name: 'Aktuelle Bewerbung neu laden' }).click();
        const confirm = await confirmEvent;

        expect(confirm.message()).toMatch(/nicht gespeicherten Eingaben verloren/);
        await confirm.dismiss();
        await reload;
        await expect(page.getByLabel(/^Position$/i)).toHaveValue('Senior Frontend');
        const reloadConfirm = page.waitForEvent('dialog');
        const reloadRequest = page
          .getByRole('button', { name: 'Aktuelle Bewerbung neu laden' })
          .click();
        const accepted = await reloadConfirm;

        await accepted.accept();
        await reloadRequest;
        await expect(page.getByLabel(/^Position$/i)).toHaveValue('Frontend');
      } else {
        await expect(page).toHaveURL(/\/resumes$/);
      }
      expect(payloads).toHaveLength(1);
      expect(payloads[0]).toMatchObject({
        resumeId: 123,
        position: 'Senior Frontend',
        stateId: mode === 'changed' ? 2 : 1,
        expectedStateId: 1,
      });
      expect(await page.evaluate(() => document.scrollingElement!.scrollWidth <= innerWidth)).toBe(
        true
      );
    });
  }

  for (const mode of ['status', 'history'] as const) {
    test(`${mode}: Statuswechsel lädt die zuvor geöffnete Bewerbung beim erneuten Öffnen frisch`, async ({
      page,
    }) => {
      let currentState = 1;
      let detailReads = 0;
      let historyReads = 0;
      const resume = () => ({
        resumeId: 123,
        ref: 0,
        position: 'Frontend',
        stateId: currentState,
        stateText: currentState === 1 ? 'Eingetragen' : 'Gesendet',
        link: '',
        comment: '',
        created: '',
        company: null,
        recrutingCompany: null,
        contactCompany: null,
        contactRecrutingCompany: null,
      });

      await page.route(apiPath('/getResumesWithUsers'), (route) =>
        route.fulfill({ json: [resume()] })
      );
      await page.route(apiPath('/resume/123'), (route) => {
        detailReads += 1;

        return route.fulfill({ json: resume() });
      });
      await page.route(apiPath('/resume/123/history'), (route) => {
        historyReads += 1;

        return route.fulfill({
          json: currentState === 1 ? [] : [{ status: 'Gesendet', date: '2026-01-02' }],
        });
      });
      await page.route(apiPath('/changeResumeStatus'), (route) => {
        currentState = 2;

        return route.fulfill({
          json: { success: true, message: 'backend.success.status.changed', stateId: 2 },
        });
      });
      await gotoPage(page, '/resumes');
      await page.getByRole('button', { name: 'Anschauen/Ändern' }).click();
      await expect(page.locator('#status')).toHaveValue('1');
      await page.getByRole('button', { name: 'Zurück zur Liste' }).click();
      await page
        .getByRole('button', {
          name: mode === 'status' ? 'Status ändern' : 'Historie',
          exact: true,
        })
        .click();
      const dialog = page.getByRole('dialog', { name: 'Frontend' });

      await dialog.getByRole('combobox').selectOption('2');
      await dialog
        .getByRole('button', { name: mode === 'status' ? 'Status ändern' : 'Bewerbung bearbeiten' })
        .click();
      if (mode === 'history') {
        await expect(dialog.getByRole('status')).toContainText('Gesendet');
        await expect(dialog.getByRole('cell', { name: 'Gesendet' })).toBeVisible();
        expect(historyReads).toBeGreaterThanOrEqual(2);
        await dialog.getByRole('button', { name: 'Abbrechen' }).click();
      }
      await expect(dialog).toBeHidden();
      await expect(page.getByText('Status: Gesendet')).toBeVisible();
      await page.getByRole('button', { name: 'Anschauen/Ändern' }).click();
      await expect(page.locator('#status')).toHaveValue('2');
      expect(detailReads).toBeGreaterThanOrEqual(2);
    });
  }

  test('Statuswechsel im Formular lädt die Bewerbung nach dem Speichern frisch', async ({
    page,
  }) => {
    let currentState = 1;
    let detailReads = 0;
    const resume = () => ({
      resumeId: 123,
      ref: 0,
      position: 'Frontend',
      stateId: currentState,
      stateText: currentState === 1 ? 'Eingetragen' : 'Gesendet',
      link: '',
      comment: '',
      created: '',
      company: null,
      recrutingCompany: null,
      contactCompany: null,
      contactRecrutingCompany: null,
    });

    await page.route(apiPath('/getResumesWithUsers'), (route) =>
      route.fulfill({ json: [resume()] })
    );
    await page.route(apiPath('/resume/123'), (route) => {
      detailReads += 1;

      return route.fulfill({ json: resume() });
    });
    await page.route(apiPath('/updateOrCreateResume'), (route) => {
      const payload = route.request().postDataJSON() as {
        stateId: number;
        expectedStateId: number;
      };

      expect(payload).toMatchObject({ stateId: 2, expectedStateId: 1 });
      currentState = payload.stateId;

      return route.fulfill({ json: { success: true, resumeId: 123 } });
    });
    await gotoPage(page, '/resumes');
    await page.getByRole('button', { name: 'Anschauen/Ändern' }).click();
    await page.locator('#status').selectOption('2');
    await page.getByRole('button', { name: /^Speichern$/i }).click();
    await expect(page).toHaveURL(/\/resumes$/);
    await expect(page.getByText('Status: Gesendet')).toBeVisible();
    await page.getByRole('button', { name: 'Anschauen/Ändern' }).click();
    await expect(page.locator('#status')).toHaveValue('2');
    expect(detailReads).toBeGreaterThanOrEqual(2);
  });

  for (const mode of ['status', 'history'] as const) {
    test(`${mode}: Konflikt bleibt sichtbar, JSON-Erfolg schließt den Dialog`, async ({ page }) => {
      const viewport =
        mode === 'status' ? { width: 375, height: 667 } : { width: 768, height: 1024 };

      test.skip(viewport.width < 768, 'mobile E2E: paused until responsive refactor (SCRUM-120)');
      await page.setViewportSize(viewport);
      const resume = {
        resumeId: 123,
        position: 'Frontend',
        stateId: 1,
        stateText: 'Eingetragen',
        created: '',
      };
      let calls = 0;

      await page.route(apiPath('/getResumesWithUsers'), (route) =>
        route.fulfill({ json: [resume] })
      );
      await page.route(apiPath('/resume/123/history'), (route) => route.fulfill({ json: [] }));
      await page.route(apiPath('/changeResumeStatus'), (route) => {
        calls += 1;

        return calls === 1
          ? route.fulfill({
              status: 409,
              json: { success: false, error: 'backend.error.conflict.statusChanged' },
            })
          : route.fulfill({
              json: { success: true, message: 'backend.success.status.changed', stateId: 2 },
            });
      });
      await gotoPage(page, '/resumes');
      await page
        .getByRole('button', {
          name: mode === 'status' ? 'Status ändern' : 'Historie',
          exact: true,
        })
        .click();
      const dialog = page.getByRole('dialog', { name: 'Frontend' });

      await dialog.getByRole('combobox').selectOption('2');
      const save = dialog.getByRole('button', {
        name: mode === 'status' ? 'Status ändern' : 'Bewerbung bearbeiten',
        exact: true,
      });

      await save.click();
      await expect(dialog.getByRole('alert')).toContainText(
        /Status.*geändert.*aktualisieren.*Bewerbung.*prüfen/
      );
      await expect(dialog).toBeVisible();
      expect(await page.evaluate(() => document.scrollingElement!.scrollWidth <= innerWidth)).toBe(
        true
      );
      expect(calls).toBe(1);
      await gotoPage(page, '/resumes');
      await page
        .getByRole('button', {
          name: mode === 'status' ? 'Status ändern' : 'Historie',
          exact: true,
        })
        .click();
      await dialog.getByRole('combobox').selectOption('2');
      await save.click();
      if (mode === 'history') {
        await expect(dialog.getByRole('status')).toContainText('Gesendet');
      } else {
        await expect(dialog).toBeHidden();
      }
      expect(calls).toBe(2);
    });
  }

  test('Bewerbung ansehen, Historie öffnen und zurückkehren per Tastatur', async ({ page }) => {
    test.skip(true, 'mobile E2E: paused until responsive refactor (SCRUM-120)');
    await page.setViewportSize({ width: 320, height: 640 });
    const resume = {
      resumeId: 123,
      position: 'Frontend',
      stateId: 1,
      stateText: 'Eingetragen',
      link: '',
      comment: '',
      created: '',
      contactCompany: { contactid: 42, name: 'Demo' },
      contactRecrutingCompany: null,
    };

    await page.route(apiPath('/getResumesWithUsers'), (route) => route.fulfill({ json: [resume] }));
    await page.route(apiPath('/resume/123'), (route) => route.fulfill({ json: resume }));
    await page.route(apiPath('/resume/123/history'), (route) => route.fulfill({ json: [] }));
    await gotoPage(page, '/resumes');

    const history = page.getByRole('button', { name: 'Historie', exact: true });
    const dialog = page.getByRole('dialog', { name: 'Frontend' });
    const viewEdit = page.getByRole('button', { name: 'Anschauen/Ändern', exact: true });

    await expect(viewEdit.locator('svg[data-icon="eye"]')).toHaveAttribute('aria-hidden', 'true');
    await expect(history.locator('svg[data-icon="table-columns"]')).toHaveAttribute(
      'aria-hidden',
      'true'
    );
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
    await history.press('Space');
    await expect(dialog.getByText('Kein Verlauf gefunden')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(history).toBeFocused();

    await viewEdit.press('Enter');
    await expect(page).toHaveURL(/\/resume\/123$/);
    await expect(
      page.getByRole('heading', { name: 'Bewerbung bearbeiten', exact: true })
    ).toBeVisible();
    await expect(history.locator('svg[data-icon="table-columns"]')).toHaveAttribute(
      'aria-hidden',
      'true'
    );
    await history.press('Enter');
    await expect(dialog.getByText('Kein Verlauf gefunden')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();

    const view = page.getByRole('button', { name: 'Ansehen', exact: true });
    const back = page.getByRole('button', { name: 'Zurück zur Liste', exact: true });

    await expect(view.locator('svg[data-icon="eye"]')).toHaveAttribute('aria-hidden', 'true');
    await expect(back.locator('svg[data-icon="angles-left"]')).toHaveAttribute(
      'aria-hidden',
      'true'
    );
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
    const viewDialog = page.waitForEvent('dialog');
    const activation = view.press('Space');
    const alert = await viewDialog;

    expect(alert.type()).toBe('alert');
    expect(alert.message()).toContain('Demo');
    await alert.accept();
    await activation;
    await back.press('Enter');
    await expect(page).toHaveURL(/\/resumes$/);
  });

  test('Der offene Statusfilter passt auf 320 px und lässt Status auswählen', async ({ page }) => {
    test.skip(true, 'mobile E2E: paused until responsive refactor (SCRUM-120)');
    await page.setViewportSize({ width: 320, height: 640 });
    await page.route(apiPath('/getResumesWithUsers'), (route) => route.fulfill({ json: [] }));
    await gotoPage(page, '/resumes');

    const trigger = page.getByRole('button', { name: 'Status', exact: true });

    await trigger.press('Enter');
    const search = page.getByRole('textbox', { name: 'suchen', exact: true });

    await expect(search).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
    await page.keyboard.press('Tab');
    await expect(search).toBeFocused();
    await search.fill('Gesendet');
    await page.keyboard.press('Tab');
    const sent = page.getByRole('checkbox', { name: 'Gesendet' });

    await expect(sent).toBeFocused();
    await page.keyboard.press('Space');
    await expect(sent).toBeChecked();
    await expect(trigger.getByText('Gesendet')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
    await page.keyboard.press('Escape');
    await expect(search).toBeHidden();
    await expect(trigger).toBeFocused();
  });

  for (const [width, height] of [
    [320, 640],
    [375, 667],
    [768, 1024],
    [1024, 768],
    [1280, 800],
  ]) {
    test(`Kopfmenü und Kontaktaktionen passen bei ${width}×${height} in DE und EN`, async ({
      page,
    }) => {
      test.skip(width < 768, 'mobile E2E: paused until responsive refactor (SCRUM-120)');
      await page.setViewportSize({ width, height });
      await page.route(apiPath('/resume/123'), (route) =>
        route.fulfill({
          json: {
            resumeId: 123,
            position: 'Frontend',
            stateId: 1,
            link: '',
            comment: '',
            created: '',
            company: { companyId: 10, name: 'Beispiel GmbH' },
            contactCompany: { contactid: 42, name: 'Demo', email: 'kontakt@example.org' },
            recrutingCompany: { companyId: 20, name: 'Recruiter GmbH' },
            contactRecrutingCompany: { contactid: 43, name: 'Recruiter Demo' },
          },
        })
      );
      await gotoPage(page, '/resume/123');

      const language = page.getByRole('combobox', { name: 'Select language' });
      const layouts = [
        {
          locale: 'de',
          menu: 'Menü',
          companySections: ['Firma', 'Recruiter'],
          contactSections: ['Firmenkontakt', 'Recruiter Kontakt'],
          selectCompany: 'Firma auswählen',
          edit: 'Bearbeiten',
          actions: ['Kontakt auswählen', 'Neuer Kontakt', 'Bearbeiten', 'Löschen'],
        },
        {
          locale: 'en',
          menu: 'Menu',
          companySections: ['Company', 'Recruiter'],
          contactSections: ['Company Contact', 'Recruiter Contact'],
          selectCompany: 'Select company',
          edit: 'Edit',
          actions: ['Select contact', 'New contact', 'Edit', 'Remove'],
        },
      ];

      for (const layout of layouts) {
        await language.selectOption(layout.locale);
        const menu = page.getByRole('button', { name: layout.menu, exact: true });

        await expect(menu).toBeVisible();
        const menuBox = await menu.boundingBox();
        const selectBox = await language.boundingBox();
        const languageLabel = page.locator('label').filter({ has: language });
        const labelBox = await languageLabel.boundingBox();
        const fieldBox = await page.getByLabel('Position', { exact: true }).boundingBox();

        expect(fieldBox?.height).toBe(42);
        expect(menuBox?.height).toBe(fieldBox?.height);
        expect(menuBox?.height).toBeLessThan(44);
        expect(menuBox?.width).toBeGreaterThanOrEqual(44);
        expect(selectBox?.width).toBeGreaterThanOrEqual(44);
        expect(labelBox?.height).toBeGreaterThanOrEqual(44);
        expect(labelBox?.width).toBe(selectBox?.width);
        expect(labelBox?.x).toBe(selectBox?.x);
        expect(labelBox?.y).toBe((selectBox?.y ?? 0) - 1);
        expect(labelBox!.x + labelBox!.width).toBeLessThan(menuBox!.x);
        expect(selectBox?.width).toBe(menuBox?.width);
        expect(selectBox?.height).toBe(menuBox?.height);
        expect(selectBox?.y).toBe(menuBox?.y);
        expect(await getControlSurfaceStyles(language)).toEqual(
          await getControlSurfaceStyles(menu)
        );
        await expect(language).toHaveCSS('appearance', 'none');
        await expect(language).toHaveCSS('padding-left', '8px');
        await expect(language).toHaveCSS('padding-right', '32px');
        await expect(languageLabel).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
        await expect(languageLabel).toHaveCSS('border-top-width', '0px');
        const [selectArrow, menuArrow] = await Promise.all([
          languageLabel.locator('svg').boundingBox(),
          menu.locator('svg').boundingBox(),
        ]);

        await expect(languageLabel.locator('svg')).toHaveAttribute('aria-hidden', 'true');
        expect(selectArrow?.width).toBe(menuArrow?.width);
        expect(selectArrow?.height).toBe(menuArrow?.height);
        expect(selectArrow!.x - selectBox!.x).toBe(menuArrow!.x - menuBox!.x + 8);
        expect(selectArrow!.y - selectBox!.y).toBe(menuArrow!.y - menuBox!.y);
        await expect(language).toHaveValue(layout.locale);
        await menu.press('Shift+Tab');
        await expect(language).toBeFocused();
        await expect(language).toHaveCSS('outline-style', 'solid');

        for (const title of layout.companySections) {
          const company = page.locator('section').filter({
            has: page.getByRole('heading', { name: title, exact: true }),
          });

          for (const [name, icon] of [
            [layout.selectCompany, 'magnifying-glass'],
            [layout.edit, 'pencil'],
          ]) {
            const button = company.getByRole('button', { name, exact: true });
            const svg = button.locator(`svg[data-icon="${icon}"]`);

            await expect(svg).toBeVisible();
            await expect(svg).toHaveAttribute('aria-hidden', 'true');
            const box = await button.boundingBox();

            expect(box?.height).toBeGreaterThanOrEqual(44);
            expect(box?.width).toBeGreaterThanOrEqual(44);
          }
        }

        for (const title of layout.contactSections) {
          const contact = page.locator('section').filter({
            has: page.getByRole('heading', { name: title, exact: true }),
          });
          const actions = contact.getByRole('button');

          await expect(actions).toHaveText(layout.actions);
          await actions.first().scrollIntoViewIfNeeded();
          const firstBox = await actions.first().boundingBox();
          const contactBox = await contact.boundingBox();

          for (const [index, icon] of ['magnifying-glass', 'plus', 'pencil', 'trash'].entries()) {
            const action = actions.nth(index);
            const svg = action.locator(`svg[data-icon="${icon}"]`);

            await expect(svg).toBeVisible();
            await expect(svg).toHaveAttribute('aria-hidden', 'true');
            await expect(action).toBeInViewport({ ratio: 1 });
            const box = await action.boundingBox();

            expect(box?.y).toBe(firstBox?.y);
            expect(box?.height).toBe(firstBox?.height);
            expect(box?.height).toBeGreaterThanOrEqual(44);
            expect(box?.width).toBeGreaterThanOrEqual(44);
            expect(await action.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
          }

          expect(contactBox?.width).toBeLessThanOrEqual(width);
          const { scrollWidth, clientWidth } = await contact.evaluate((el) => ({
            scrollWidth: el.scrollWidth,
            clientWidth: el.clientWidth,
          }));

          expect(scrollWidth, layout.locale).toBeLessThanOrEqual(clientWidth);
        }
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
      }
    });

    test(`Neue Bewerbung per Tastatur bei ${width}×${height}`, async ({ page }) => {
      test.skip(width < 768, 'mobile E2E: paused until responsive refactor (SCRUM-120)');
      await page.setViewportSize({ width, height });
      await page.route(apiPath('/meanrede'), (route) =>
        route.fulfill({ json: { name: 'Demo', anredeText: 'Hallo' } })
      );
      await page.route(apiPath('/getResumesWithUsers'), (route) => route.fulfill({ json: [] }));
      await gotoPage(page, '/resumes');
      await expect(page.getByRole('heading', { name: /Hallo Demo/ })).toBeVisible();

      const menuButton = page.getByRole('button', { name: 'Menü', exact: true });
      const menu = page.getByRole('menu');
      const create = menu.getByRole('menuitem', { name: 'Neue Bewerbung', exact: true });

      await menuButton.press('ArrowDown');
      await expect(create).toBeVisible();
      await expect(create).toHaveAttribute('data-focus', '');
      await expect(create.locator('svg[data-icon="plus"]')).toHaveAttribute('aria-hidden', 'true');
      const createTarget = await create.boundingBox();

      expect(createTarget?.width).toBeGreaterThanOrEqual(44);
      expect(createTarget?.height).toBeGreaterThanOrEqual(44);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        width
      );

      await page.keyboard.press('Escape');
      await expect(menu).toBeHidden();
      await expect(menuButton).toBeFocused();
      await expect(menuButton).toHaveCSS('outline-style', 'solid');

      await page.keyboard.press('ArrowDown');
      await page.keyboard.press('Enter');
      await expect(page).toHaveURL(/\/resume\/0$/);

      const save = page.getByRole('button', { name: 'Speichern', exact: true });

      await expect(save.locator('svg[data-icon="check"]')).toHaveAttribute('aria-hidden', 'true');
      const saveTarget = await save.boundingBox();

      expect(saveTarget?.width).toBeGreaterThanOrEqual(44);
      expect(saveTarget?.height).toBeGreaterThanOrEqual(44);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        width
      );

      await page.getByLabel(/^Position$/i).fill('Frontend Entwickler');
      await page.locator('#status').selectOption({ label: 'Eingetragen' });
      await save.press('Space');
      await expect(page).toHaveURL(/\/resumes$/);
    });
  }
});

test.describe('Compact header controls on touch devices', () => {
  test.use({ hasTouch: true });

  for (const [width, height] of [
    [320, 640],
    [375, 667],
    [768, 1024],
    [1024, 768],
  ]) {
    test(`Touch targets stay usable at ${width}×${height} in DE and EN`, async ({ page }) => {
      test.skip(width < 768, 'mobile E2E: paused until responsive refactor (SCRUM-120)');
      await page.setViewportSize({ width, height });
      await page.route(apiPath('/meanrede'), (route) => route.fulfill({ status: 401 }));
      await gotoPage(page, '/login');

      const language = page.getByRole('combobox', { name: 'Select language' });
      const updates = [
        { locale: 'de', label: 'Menü' },
        { locale: 'en', label: 'Menu' },
      ];

      for (const { locale, label } of updates) {
        await language.selectOption(locale);
        const menu = page.getByRole('button', { name: label, exact: true });

        await expect(menu).toBeVisible();
        const button = (await menu.boundingBox())!;
        const select = (await language.boundingBox())!;

        const field = (await page.locator('#loginname').boundingBox())!;

        expect(button.height).toBe(field.height);
        expect(button.height).toBeLessThan(44);
        expect(button.width).toBeGreaterThanOrEqual(44);
        expect(select.height).toBeLessThan(44);
        expect(select.width).toBeGreaterThanOrEqual(44);
        expect(select.height).toBe(button.height);
        expect(select.height).toBe(field.height);
        expect(select.y).toBe(button.y);
        expect(select.width).toBe(button.width);
        expect(await getControlSurfaceStyles(language)).toEqual(
          await getControlSurfaceStyles(menu)
        );
        await expect(language).toHaveCSS('appearance', 'none');
        expect(select.x + select.width).toBeLessThan(button.x);

        for (const y of [button.y - 1, button.y + button.height]) {
          await page.touchscreen.tap(button.x + button.width / 2, y);
          await expect(page.getByRole('menu')).toBeVisible();
          await page.keyboard.press('Escape');
          await expect(page.getByRole('menu')).toBeHidden();
        }

        const languageLabel = page.locator('label').filter({ has: language });
        const labelBox = (await languageLabel.boundingBox())!;

        expect(labelBox.height).toBeGreaterThanOrEqual(44);
        expect(labelBox.width).toBeGreaterThanOrEqual(44);
        expect(labelBox.x + labelBox.width).toBeLessThan(button.x);
        expect(labelBox.y + 0.5).toBeLessThan(select.y);
        expect(labelBox.y + labelBox.height - 0.5).toBeGreaterThan(select.y + select.height);
        expect(await page.evaluate(() => window.matchMedia('(any-pointer: coarse)').matches)).toBe(
          true
        );
        await expect(languageLabel).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
        await expect(languageLabel).toHaveCSS('border-top-width', '0px');

        const edgePoints = [
          [labelBox.x + labelBox.width / 2, labelBox.y + 0.5],
          [labelBox.x + labelBox.width / 2, labelBox.y + labelBox.height - 0.5],
          [labelBox.x + 0.5, labelBox.y + labelBox.height / 2],
          [labelBox.x + labelBox.width - 0.5, labelBox.y + labelBox.height / 2],
        ];

        for (const [x, y] of edgePoints) {
          await language.evaluate((el) => {
            el.removeAttribute('data-label-edge-touch');
            el.removeAttribute('data-label-activated');
            el.parentElement?.addEventListener(
              'touchstart',
              (event) => el.setAttribute('data-label-edge-touch', String(event.isTrusted)),
              { once: true }
            );
            el.addEventListener(
              'click',
              (event) => el.setAttribute('data-label-activated', String(event.isTrusted)),
              { once: true }
            );
          });
          await page.touchscreen.tap(x, y);
          await expect(language).toHaveAttribute('data-label-edge-touch', 'true');
          await expect(language).toHaveAttribute('data-label-activated', 'true');
          await page.keyboard.press('Escape');
        }

        await language.evaluate((el) => {
          el.removeAttribute('data-native-touch');
          el.addEventListener(
            'touchstart',
            (event) => el.setAttribute('data-native-touch', String(event.isTrusted)),
            { once: true }
          );
        });

        await page.touchscreen.tap(select.x + select.width / 2, select.y);
        await expect(language).toHaveAttribute('data-native-touch', 'true');
        await page.keyboard.press('Escape');
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
      }
    });
  }
});
