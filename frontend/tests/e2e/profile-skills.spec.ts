import { test, expect } from '@playwright/test';
import { apiPath, gotoPage } from './support';

type Skill = { id: number; skillName: string; level: number; displayOrder: number };

test.setTimeout(60_000);

test.beforeEach(async ({ page }) => {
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

for (const width of [320, 375, 768, 1024]) {
  test(`Fähigkeiten verwalten und nach Neuladen behalten (${width}px)`, async ({ page }) => {
    test.skip(width < 768, 'mobile E2E: paused until responsive refactor (SCRUM-120)');
    await page.setViewportSize({ width, height: width === 768 ? 1024 : 667 });
    let skills: Skill[] = [];
    let nextId = 1;
    let reads = 0;

    await page.route(apiPath('/me/skills'), async (route) => {
      if (route.request().method() === 'GET') {
        reads++;

        return route.fulfill({ json: { success: true, skills } });
      }
      if (route.request().method() === 'POST') {
        const body = route.request().postDataJSON() as { skillName: string };

        if (
          skills.some((skill) => skill.skillName.toLowerCase() === body.skillName.toLowerCase())
        ) {
          return route.fulfill({
            status: 409,
            json: { success: false, error: 'backend.error.conflict.skillExists' },
          });
        }
        const skill = { id: nextId++, skillName: body.skillName, level: 1, displayOrder: 0 };

        skills.push(skill);

        return route.fulfill({ status: 201, json: { success: true, skill } });
      }

      return route.fulfill({ status: 405 });
    });
    await page.route(
      (url) => apiPath(`/me/skills/${skills[0]?.id}`)(url),
      (route) => {
        expect(route.request().method()).toBe('DELETE');
        skills = skills.filter((skill) => !route.request().url().endsWith(`/${skill.id}`));

        return route.fulfill({ json: { success: true } });
      }
    );

    await gotoPage(page, '/profile');
    const input = page.getByLabel('Fähigkeit', { exact: true });
    const add = page.getByRole('button', { name: 'Hinzufügen', exact: true });

    for (const name of ['TypeScript', 'PHP']) {
      await input.fill(name);
      await add.click();
      await expect(page.getByRole('button', { name: `Fähigkeit ${name} entfernen` })).toBeVisible();
    }

    const previousReads = reads;

    await gotoPage(page, '/profile');
    await expect.poll(() => reads).toBeGreaterThan(previousReads);
    for (const name of ['TypeScript', 'PHP']) {
      await expect(page.getByRole('button', { name: `Fähigkeit ${name} entfernen` })).toBeVisible();
    }
    expect(await page.evaluate(() => document.scrollingElement!.scrollWidth <= innerWidth)).toBe(
      true
    );
    const main = page.getByRole('main');

    expect(await main.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);

    await page.getByRole('button', { name: 'Fähigkeit TypeScript entfernen' }).click();
    await expect(page.getByRole('button', { name: 'Fähigkeit TypeScript entfernen' })).toHaveCount(
      0
    );
    await expect(page.getByRole('button', { name: 'Fähigkeit PHP entfernen' })).toBeVisible();
    await gotoPage(page, '/profile');
    await expect(page.getByRole('button', { name: 'Fähigkeit PHP entfernen' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Fähigkeit TypeScript entfernen' })).toHaveCount(
      0
    );
  });
}

test('Duplikate und Serverfehler verändern die gespeicherten Fähigkeiten nicht', async ({
  page,
}) => {
  const skills: Skill[] = [{ id: 1, skillName: 'PHP', level: 1, displayOrder: 0 }];

  await page.route(apiPath('/me/skills'), (route) => {
    if (route.request().method() === 'GET') {
      return route.fulfill({ json: { success: true, skills } });
    }
    const { skillName } = route.request().postDataJSON() as { skillName: string };

    return route.fulfill({
      status: skillName.toLowerCase() === 'php' ? 409 : 500,
      json: {
        success: false,
        error:
          skillName.toLowerCase() === 'php'
            ? 'backend.error.conflict.skillExists'
            : 'backend.error.internal',
      },
    });
  });
  await page.route(apiPath('/me/skills/1'), (route) =>
    route.fulfill({ status: 500, json: { success: false, error: 'backend.error.internal' } })
  );

  await gotoPage(page, '/profile');
  const input = page.getByLabel('Fähigkeit', { exact: true });
  const add = page.getByRole('button', { name: 'Hinzufügen', exact: true });
  const remove = page.getByRole('button', { name: 'Fähigkeit PHP entfernen' });

  await expect(remove).toBeVisible();
  await input.fill('PHP');
  await add.click();
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(remove).toHaveCount(1);
  await input.fill('Fehler');
  await expect(page.getByRole('alert')).toHaveCount(0);
  await add.click();
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(remove).toBeVisible();
  const failedDelete = page.waitForResponse(
    (response) =>
      response.url().endsWith('/me/skills/1') && response.request().method() === 'DELETE'
  );

  await remove.click();
  expect((await failedDelete).status()).toBe(500);
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(remove).toBeVisible();
});
