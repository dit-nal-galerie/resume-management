import { test, expect, type Page } from '@playwright/test';
import { apiPath, DEV_ORIGIN, gotoPage } from './support';
import type {
  SkillCategory,
  SkillItem,
  SkillLevelPreferences,
  SkillList,
} from '../../src/shared/api/queries';

test.setTimeout(60_000);
test.use({ serviceWorkers: 'block' });

async function mockSkills(page: Page) {
  let lists: SkillList[] = [];
  let items: SkillItem[] = [];
  let nextList = 1;
  let nextItem = 1;
  let reads = 0;
  const preferences: SkillLevelPreferences = {
    professional: true,
    technical: true,
    soft: true,
    languages: true,
    other: false,
  };

  await page.route(apiPath('/me/skill-level-preferences'), async (route) => {
    if (route.request().method() === 'PUT') {
      const body = route.request().postDataJSON() as {
        category: SkillCategory;
        showLevel: boolean;
      };

      preferences[body.category] = body.showLevel;
    }

    return route.fulfill({
      json:
        route.request().method() === 'PUT'
          ? {
              success: true,
              preference: {
                category: route.request().postDataJSON().category,
                showLevel: route.request().postDataJSON().showLevel,
              },
            }
          : { success: true, preferences },
    });
  });

  await page.route(apiPath('/me/skill-lists'), async (route) => {
    if (route.request().method() === 'GET') {
      reads++;

      return route.fulfill({ json: { success: true, lists } });
    }
    const body = route.request().postDataJSON() as Pick<SkillList, 'category' | 'title'>;
    const list = { ...body, id: nextList++, displayOrder: lists.length };

    lists.push(list);

    return route.fulfill({ status: 201, json: { success: true, list } });
  });
  await page.route(
    (url) =>
      /\/me\/skill-lists\/\d+(?:\/items(?:\/batch)?)?$/.test(url.pathname) &&
      apiPath(url.pathname)(url),
    async (route) => {
      const request = route.request();
      const pathname = new URL(request.url()).pathname;
      const id = Number(pathname.match(/skill-lists\/(\d+)/)?.[1]);

      if (pathname.endsWith('/items')) {
        return route.fulfill({
          json: {
            success: true,
            items: items
              .filter((item) => item.listId === id)
              .map((item) => ({
                ...item,
                showLevel: preferences[lists.find((list) => list.id === id)!.category],
              })),
          },
        });
      }
      if (pathname.endsWith('/batch')) {
        const body = request.postDataJSON() as { items: { name: string }[] };
        const added = body.items.map(({ name }) => ({
          id: nextItem++,
          listId: id,
          name,
          level: null,
          showLevel: false,
          displayOrder: items.length,
        }));

        items.push(...added);

        return route.fulfill({ status: 201, json: { success: true, items: added } });
      }
      if (request.method() === 'PUT') {
        const body = request.postDataJSON() as SkillList;

        lists = lists.map((list) => (list.id === id ? { ...list, ...body } : list));
      } else {
        lists = lists.filter((list) => list.id !== id);
        items = items.filter((item) => item.listId !== id);
      }

      return route.fulfill({ json: { success: true } });
    }
  );
  await page.route(
    (url) => /\/me\/skill-items\/\d+$/.test(url.pathname) && apiPath(url.pathname)(url),
    async (route) => {
      const id = Number(new URL(route.request().url()).pathname.split('/').pop());

      if (route.request().method() === 'PUT') {
        const body = route.request().postDataJSON() as SkillItem;

        items = items.map((item) => (item.id === id ? { ...item, ...body } : item));
      } else {
        items = items.filter((item) => item.id !== id);
      }

      return route.fulfill({ json: { success: true } });
    }
  );

  return {
    reads: () => reads,
    itemLevel: (name: string) => items.find((item) => item.name === name)?.level,
  };
}

test.beforeEach(async ({ context, page }) => {
  // Registered first: the page-level mocks take precedence. All other browser
  // API requests are blocked, including same-origin fetches and popup requests.
  await context.route('**/*', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const isNavigation = request.isNavigationRequest();
    const isViteResource =
      url.origin === DEV_ORIGIN &&
      request.method() === 'GET' &&
      !['fetch', 'xhr', 'eventsource'].includes(request.resourceType()) &&
      (!isNavigation || ['/skills', '/profile'].includes(url.pathname));

    if (isViteResource) return route.continue();

    return route.abort('blockedbyclient');
  });

  const replies: Record<string, unknown> = {
    '/meanrede': { name: 'Demo', anredeText: '' },
    '/me': { loginid: 1, loginname: 'demo', name: 'Demo', email: 'demo@example.com' },
    '/getAnrede': [],
    '/me/consent': { success: true, consent: null },
  };

  for (const [path, json] of Object.entries(replies)) {
    await page.route(apiPath(path), (route) => route.fulfill({ json }));
  }
  await page.route(apiPath('/me/photo'), (route) =>
    route.fulfill({ status: 404, json: { success: false } })
  );
});

const categories: [SkillCategory, string][] = [
  ['professional', 'Professional Skills'],
  ['technical', 'Technical Skills'],
  ['soft', 'Soft Skills'],
  ['languages', 'Sprachen'],
  ['other', 'Sonstige'],
];

for (const width of [320, 375, 768, 1024]) {
  test(`Fähigkeiten verwalten und nach Neuladen behalten (${width}px)`, async ({ page }) => {
    test.skip(width < 768, 'mobile E2E: paused until responsive refactor (SCRUM-120)');
    await page.setViewportSize({ width, height: width === 768 ? 1024 : 667 });
    const { reads, itemLevel } = await mockSkills(page);

    await gotoPage(page, '/skills');

    for (const [category, label] of categories) {
      const section = page.getByRole('region', { name: label, exact: true });

      await expect(section).toBeVisible();
      await expect(section.getByRole('checkbox', { name: 'Level anzeigen' })).toHaveCount(
        category === 'other' ? 0 : 1
      );
      await section.getByRole('button', { name: 'Liste hinzufügen' }).click();
      await expect(section.getByLabel('Fähigkeiten (durch Komma getrennt)')).toBeVisible();
      await expect(section.getByLabel('Listentitel (optional)')).toHaveCount(
        category === 'technical' ? 1 : 0
      );
    }

    const technical = page.getByRole('region', { name: 'Technical Skills' });

    await technical.getByLabel('Listentitel (optional)').fill('Werkzeuge');
    await technical.getByRole('button', { name: 'Titel speichern' }).click();
    await technical
      .getByLabel('Fähigkeiten (durch Komma getrennt)')
      .fill('TypeScript, PHP,  React ');
    await technical.getByRole('button', { name: 'Fähigkeiten hinzufügen' }).click();
    for (const name of ['TypeScript', 'PHP', 'React']) {
      await expect(
        technical.getByRole('button', { name: `Fähigkeit ${name} entfernen` })
      ).toBeVisible();
    }
    const typeScript = technical.locator('li').filter({ hasText: 'TypeScript' });

    const technicalCheckbox = technical.getByRole('checkbox', { name: 'Level anzeigen' });
    const slider = typeScript.getByRole('slider');

    await expect(technicalCheckbox).toBeChecked();
    await technicalCheckbox.click();
    await expect(technicalCheckbox).not.toBeChecked();
    await expect(slider).toBeDisabled();
    await expect(typeScript.getByRole('button', { name: 'Level speichern' })).toBeDisabled();
    await technicalCheckbox.click();
    await expect(technicalCheckbox).toBeChecked();
    await expect(slider).toBeEnabled();
    await expect(slider).toHaveAttribute('min', '0');
    await expect(slider).toHaveAttribute('max', '4');
    await expect(slider).toHaveAttribute('step', '1');
    for (const [value, text, stored] of [
      ['1', 'Grundkenntnisse', 'basic'],
      ['2', 'Fortgeschritten', 'intermediate'],
      ['3', 'Sehr fortgeschritten', 'advanced'],
      ['4', 'Experte', 'expert'],
    ]) {
      await slider.fill(value);
      await expect(slider).toHaveAttribute('aria-valuetext', text);
      await typeScript.getByRole('button', { name: 'Level speichern' }).click();
      await expect.poll(() => itemLevel('TypeScript')).toBe(stored);
    }

    const languages = page.getByRole('region', { name: 'Sprachen' });

    await languages.getByLabel('Fähigkeiten (durch Komma getrennt)').fill('Deutsch');
    await languages.getByRole('button', { name: 'Fähigkeiten hinzufügen' }).click();
    const german = languages.locator('li').filter({ hasText: 'Deutsch' });

    const languageCheckbox = languages.getByRole('checkbox', { name: 'Level anzeigen' });
    const languageSlider = german.getByRole('slider');

    await expect(languageCheckbox).toBeChecked();
    await languageCheckbox.click();
    await expect(languageCheckbox).not.toBeChecked();
    await expect(languageSlider).toBeDisabled();
    await languageCheckbox.click();
    await expect(languageCheckbox).toBeChecked();
    await expect(languageSlider).toBeEnabled();
    await expect(languageSlider).toHaveAttribute('min', '0');
    await expect(languageSlider).toHaveAttribute('max', '7');
    await expect(languageSlider).toHaveAttribute('step', '1');
    for (const [index, level] of ['A1', 'A2', 'B1', 'B2', 'C1', 'C2', 'Muttersprache'].entries()) {
      await languageSlider.fill(String(index + 1));
      await expect(languageSlider).toHaveAttribute('aria-valuetext', level);
    }
    await german.getByRole('button', { name: 'Level speichern' }).click();
    await expect.poll(() => itemLevel('Deutsch')).toBe('Muttersprache');
    await expect(german.getByRole('slider')).toHaveAttribute('aria-valuetext', 'Muttersprache');

    const other = page.getByRole('region', { name: 'Sonstige' });

    await other.getByLabel('Fähigkeiten (durch Komma getrennt)').fill('Ehrenamt');
    await other.getByRole('button', { name: 'Fähigkeiten hinzufügen' }).click();
    await expect(other.getByRole('button', { name: 'Fähigkeit Ehrenamt entfernen' })).toBeVisible();
    await expect(other.getByRole('slider')).toHaveCount(0);
    await expect(other.getByRole('button', { name: 'Level speichern' })).toHaveCount(0);

    await technicalCheckbox.click();
    await expect(technicalCheckbox).not.toBeChecked();
    await expect(slider).toBeDisabled();
    await expect(typeScript.getByRole('button', { name: 'Level speichern' })).toBeDisabled();
    await expect(languageSlider).toBeEnabled();

    const previousReads = reads();

    await page.reload();
    await expect.poll(reads).toBeGreaterThan(previousReads);
    await expect(technical.getByLabel('Listentitel (optional)')).toHaveValue('Werkzeuge');
    await expect(typeScript.getByRole('slider')).toHaveValue('4');
    await expect(technicalCheckbox).not.toBeChecked();
    await expect(slider).toBeDisabled();
    await expect(german.getByRole('slider')).toHaveAttribute('aria-valuetext', 'Muttersprache');
    await expect(languageCheckbox).toBeChecked();
    await expect(languageSlider).toBeEnabled();
    await expect(other.getByRole('slider')).toHaveCount(0);
    await technicalCheckbox.click();
    await expect(technicalCheckbox).toBeChecked();
    await expect(slider).toBeEnabled();
    await expect(slider).toHaveAttribute('aria-valuetext', 'Experte');
    page.once('dialog', (dialog) => void dialog.accept());
    await other.getByRole('button', { name: 'Fähigkeit Ehrenamt entfernen' }).click();
    await expect(other.getByRole('button', { name: 'Fähigkeit Ehrenamt entfernen' })).toHaveCount(
      0
    );
    await expect(typeScript).toBeVisible();
    expect(await page.evaluate(() => document.scrollingElement!.scrollWidth <= innerWidth)).toBe(
      true
    );
    expect(
      await page.getByRole('main').evaluate((element) => element.scrollWidth <= element.clientWidth)
    ).toBe(true);

    page.on('dialog', (dialog) => dialog.accept());
    await technical.getByRole('button', { name: 'Fähigkeit PHP entfernen' }).click();
    await expect(technical.getByRole('button', { name: 'Fähigkeit PHP entfernen' })).toHaveCount(0);
    await technical.getByRole('button', { name: 'Liste löschen' }).click();
    await expect(technical.getByLabel('Listentitel (optional)')).toHaveCount(0);
    await page.reload();
    await expect(technical.getByLabel('Listentitel (optional)')).toHaveCount(0);
    await expect(german.getByRole('slider')).toHaveAttribute('aria-valuetext', 'Muttersprache');
  });
}

test('Das Profil enthält keinen alten Fähigkeiten-Editor', async ({ page }) => {
  await gotoPage(page, '/profile');
  await expect(page.getByLabel('Fähigkeit', { exact: true })).toHaveCount(0);
});
