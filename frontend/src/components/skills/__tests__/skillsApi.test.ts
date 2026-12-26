import { addSkill, deleteSkill, listSkills } from '../../../shared/api/queries';
import { apiRequest } from '../../../shared/api/apiRequest';

jest.mock('../../../shared/api/apiRequest', () => ({ apiRequest: jest.fn() }));
const request = jest.mocked(apiRequest);

test('skill requests carry the expected identity and contract', async () => {
  const skill = { id: 2, skillName: 'React', level: 1, displayOrder: 0 };

  request
    .mockResolvedValueOnce({ success: true, skills: [skill] })
    .mockResolvedValueOnce({ success: true, skill })
    .mockResolvedValueOnce({ success: true });
  await expect(listSkills(7)).resolves.toEqual([skill]);
  await expect(addSkill(7, 'React')).resolves.toEqual(skill);
  await deleteSkill(7, 2);
  expect(request).toHaveBeenNthCalledWith(
    1,
    '/me/skills',
    expect.objectContaining({ headers: { 'X-Expected-Login-Id': '7' } })
  );
  expect(request).toHaveBeenNthCalledWith(
    2,
    '/me/skills',
    expect.objectContaining({ method: 'POST', body: JSON.stringify({ skillName: 'React' }) })
  );
  expect(request).toHaveBeenNthCalledWith(
    3,
    '/me/skills/2',
    expect.objectContaining({ method: 'DELETE', headers: { 'X-Expected-Login-Id': '7' } })
  );
});
