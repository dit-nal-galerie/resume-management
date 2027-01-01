import {
  validCareerValues,
  careerErrors,
  listCareer,
  saveCareer,
  deleteCareer,
  entriesForCategory,
} from '../careerData';
import { apiRequest } from '../../../shared/api/apiRequest';

jest.mock('../../../shared/api/apiRequest', () => ({ apiRequest: jest.fn() }));
const request = apiRequest as jest.Mock;

const education = {
  institution: 'School',
  field_of_study: 'IT',
  qualification: 'Degree',
  start_date: '2020-01-01',
  end_date: null,
};

it('keeps education categories independent', () => {
  const school = { ...education, id: 1, category: 'Schule' as const };
  const study = { ...education, id: 2, category: 'Studium' as const };
  const training = { ...education, id: 3, category: 'Weiterbildung' as const };

  expect(entriesForCategory([school, study, training], 'Schule')).toEqual([school]);
  expect(entriesForCategory([school, study, training], 'Studium')).toEqual([study]);
  expect(entriesForCategory([school, study, training], 'Weiterbildung')).toEqual([training]);
  expect(entriesForCategory([school, study, training], 'Arbeit')).toEqual([]);
});

it('identifies individual validation failures', () => {
  expect(
    careerErrors('education', { ...education, institution: ' ', end_date: '2019-01-01' })
  ).toEqual({
    institution: 'required',
    end_date: 'dateOrder',
  });
  expect(
    careerErrors('education', {
      ...education,
      institution: 'x'.repeat(256),
      start_date: '0999-01-01',
    })
  ).toEqual({
    institution: 'length',
    start_date: 'date',
  });
  expect(
    careerErrors('experience', {
      employer: 'a',
      position: 'b',
      responsibilities: 'é'.repeat(32768),
      start_date: '2020-01-01',
      end_date: null,
    })
  ).toEqual({ responsibilities: 'bytes' });
});

it('validates required fields, dates, Unicode lengths and UTF-8 bytes', () => {
  expect(validCareerValues('education', education)).toBe(true);
  expect(validCareerValues('education', { ...education, end_date: '2019-01-01' })).toBe(false);
  expect(validCareerValues('education', { ...education, start_date: '0999-01-01' })).toBe(false);
  expect(validCareerValues('education', { ...education, start_date: '1900-02-29' })).toBe(false);
  expect(validCareerValues('education', { ...education, start_date: '2000-02-29' })).toBe(true);
  expect(validCareerValues('education', { ...education, end_date: '2021-04-31' })).toBe(false);
  expect(validCareerValues('education', { ...education, institution: '😀'.repeat(255) })).toBe(
    true
  );
  expect(validCareerValues('education', { ...education, institution: '😀'.repeat(256) })).toBe(
    false
  );
  const experience = {
    employer: 'A',
    position: 'B',
    responsibilities: 'é'.repeat(32768),
    start_date: '2020-01-01',
    end_date: null,
  };

  expect(validCareerValues('experience', experience)).toBe(false);
  expect(validCareerValues('experience', { ...experience, responsibilities: ' ' })).toBe(false);
});

it('uses the career API contract', async () => {
  request.mockResolvedValue({ success: true, entries: [education] });
  expect(await listCareer('education', 42)).toEqual([education]);
  await saveCareer('education', education, undefined, 42);
  await saveCareer('education', education, 7, 42);
  await deleteCareer('education', 7, 42);
  expect(request).toHaveBeenNthCalledWith(
    1,
    '/me/education',
    expect.objectContaining({ headers: { 'X-Expected-Login-Id': '42' } })
  );
  expect(request).toHaveBeenNthCalledWith(
    2,
    '/me/education',
    expect.objectContaining({
      method: 'POST',
      body: JSON.stringify(education),
      headers: { 'Content-Type': 'application/json', 'X-Expected-Login-Id': '42' },
    })
  );
  expect(request).toHaveBeenNthCalledWith(
    3,
    '/me/education/7',
    expect.objectContaining({
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'X-Expected-Login-Id': '42' },
    })
  );
  expect(request).toHaveBeenNthCalledWith(4, '/me/education/7', {
    method: 'DELETE',
    headers: { 'X-Expected-Login-Id': '42' },
  });
});

it.each(['education', 'experience'] as const)(
  'sends the original session id when saving %s',
  async (type) => {
    request.mockClear();
    request.mockResolvedValue({ entry: { ...education, id: 7 } });
    const sid = 'a'.repeat(43);

    await saveCareer(type, education, undefined, 42, sid);
    await saveCareer(type, education, 7, 42, sid);
    for (const [, options] of request.mock.calls) {
      expect(options.headers['X-Expected-Session-Id']).toBe(sid);
    }
  }
);

it.each(['education', 'experience'] as const)(
  'sends the verified session on %s deletion',
  async (type) => {
    request.mockClear();
    request.mockResolvedValue({ success: true });
    const sid = 'a'.repeat(43);

    await deleteCareer(type, 7, 42, sid);
    expect(request).toHaveBeenCalledWith(`/me/${type}/7`, {
      method: 'DELETE',
      headers: { 'X-Expected-Login-Id': '42', 'X-Expected-Session-Id': sid },
    });
  }
);
