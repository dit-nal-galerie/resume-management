import { expect, test } from '@playwright/test';

const api = 'http://127.0.0.1:43178';
const pdf = Buffer.from('%PDF-1.4\n% real-stack attachment\n%%EOF\n');

test('registers a run-scoped account and exercises owned education attachment', async ({
  request,
}) => {
  const marker = process.env.REAL_STACK_MARKER;
  const loginname = process.env.REAL_STACK_LOGIN;
  const password = process.env.REAL_STACK_PASSWORD;
  const email = process.env.REAL_STACK_EMAIL;

  if (!marker || !loginname || !password || !email)
    throw new Error('Missing real-stack environment');

  const registration = await request.post(`${api}/createOrUpdateUser`, {
    data: {
      isNew: true,
      loginname,
      password,
      password2: password,
      email,
      name: marker,
      anrede: 1,
    },
  });

  expect(registration.status()).toBe(201);
  const authenticated = await request.post(`${api}/login`, {
    data: { loginname, password },
  });

  expect(authenticated.ok()).toBe(true);
  const profileResponse = await request.get(`${api}/me`);

  expect(profileResponse.status()).toBe(200);
  const identity = Number((await profileResponse.json()).loginid);

  expect(Number.isSafeInteger(identity) && identity > 0).toBe(true);
  const headers = { 'X-Expected-Login-Id': String(identity) };
  const entryResponse = await request.post(`${api}/me/education`, {
    headers,
    data: {
      category: 'Schule',
      institution: marker,
      field_of_study: 'real-stack',
      qualification: 'real-stack',
      start_date: '2020-01-01',
      end_date: null,
    },
  });

  expect(entryResponse.status()).toBe(201);
  const entryId = Number((await entryResponse.json()).entry.id);

  expect(Number.isSafeInteger(entryId) && entryId > 0).toBe(true);
  const filesPath = `${api}/me/education/${entryId}/files`;
  const uploaded = await request.post(filesPath, {
    headers,
    multipart: { file: { name: `${marker}.pdf`, mimeType: 'application/pdf', buffer: pdf } },
  });

  expect(uploaded.status()).toBe(201);
  const listResponse = await request.get(filesPath, { headers });

  expect(listResponse.ok()).toBe(true);
  const files = (await listResponse.json()).files as Array<{ id: number; name: string }>;

  expect(files).toHaveLength(1);
  expect(files[0].name).toBe(`${marker}.pdf`);
  const download = await request.get(`${filesPath}/${files[0].id}`, { headers });

  expect(download.ok()).toBe(true);
  expect(await download.body()).toEqual(pdf);
});
