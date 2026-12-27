import {
  addSkillItems,
  createSkillList,
  deleteSkillItem,
  deleteSkillList,
  listSkillItems,
  listSkillLists,
  getSkillLevelPreferences,
  updateSkillLevelPreference,
  updateSkillItem,
  updateSkillList,
} from '../queries';
import { apiRequest } from '../apiRequest';

jest.mock('../apiRequest', () => ({ apiRequest: jest.fn(), ApiError: class extends Error {} }));
const request = apiRequest as jest.MockedFunction<typeof apiRequest>;

beforeEach(() => request.mockReset());

test('reads and updates category level preferences with identity', async () => {
  const preferences = {
    professional: true,
    technical: true,
    soft: true,
    languages: false,
    other: false,
  };
  const signal = new AbortController().signal;

  request.mockResolvedValueOnce({ success: true, preferences });
  await expect(getSkillLevelPreferences(7, signal)).resolves.toEqual(preferences);
  await updateSkillLevelPreference(7, 'languages', false);
  expect(request).toHaveBeenNthCalledWith(1, '/me/skill-level-preferences', {
    headers: { 'X-Expected-Login-Id': '7' },
    signal,
  });
  expect(request).toHaveBeenNthCalledWith(2, '/me/skill-level-preferences', {
    method: 'PUT',
    headers: { 'X-Expected-Login-Id': '7', 'Content-Type': 'application/json' },
    body: JSON.stringify({ category: 'languages', showLevel: false }),
  });
});

test('reads lists and items with identity and cancellation', async () => {
  const signal = new AbortController().signal;
  const lists = [{ id: 1, category: 'soft', title: null, displayOrder: 0 }];
  const items = [
    { id: 2, listId: 1, name: 'Teamwork', level: null, showLevel: false, displayOrder: 0 },
  ];

  request
    .mockResolvedValueOnce({ success: true, lists })
    .mockResolvedValueOnce({ success: true, items });
  await expect(listSkillLists(7, signal)).resolves.toEqual(lists);
  await expect(listSkillItems(7, 1, signal)).resolves.toEqual(items);
  expect(request).toHaveBeenNthCalledWith(1, '/me/skill-lists', {
    headers: { 'X-Expected-Login-Id': '7' },
    signal,
  });
  expect(request).toHaveBeenNthCalledWith(2, '/me/skill-lists/1/items', {
    headers: { 'X-Expected-Login-Id': '7' },
    signal,
  });
});

test('writes lists and items using the backend contract', async () => {
  const list = { category: 'soft' as const, title: 'People', displayOrder: 3 };
  const item = { name: 'Teamwork', level: null, showLevel: false, displayOrder: 4 };

  request.mockResolvedValueOnce({ success: true, list: { id: 1, ...list } });
  await expect(createSkillList(7, list)).resolves.toEqual({ id: 1, ...list });
  await updateSkillList(7, 1, list);
  request.mockResolvedValueOnce({ success: true, items: [{ id: 2, listId: 1, ...item }] });
  await expect(addSkillItems(7, 1, [item])).resolves.toEqual([{ id: 2, listId: 1, ...item }]);
  await updateSkillItem(7, 2, item);
  await deleteSkillList(7, 1);
  await deleteSkillItem(7, 2);
  const headers = { 'X-Expected-Login-Id': '7', 'Content-Type': 'application/json' };

  expect(request).toHaveBeenNthCalledWith(1, '/me/skill-lists', {
    method: 'POST',
    headers,
    body: JSON.stringify(list),
  });
  expect(request).toHaveBeenNthCalledWith(2, '/me/skill-lists/1', {
    method: 'PUT',
    headers,
    body: JSON.stringify(list),
  });
  expect(request).toHaveBeenNthCalledWith(3, '/me/skill-lists/1/items/batch', {
    method: 'POST',
    headers,
    body: JSON.stringify({ items: [item] }),
  });
  expect(request).toHaveBeenNthCalledWith(4, '/me/skill-items/2', {
    method: 'PUT',
    headers,
    body: JSON.stringify(item),
  });
  expect(request).toHaveBeenNthCalledWith(5, '/me/skill-lists/1', {
    method: 'DELETE',
    headers: { 'X-Expected-Login-Id': '7' },
  });
  expect(request).toHaveBeenNthCalledWith(6, '/me/skill-items/2', {
    method: 'DELETE',
    headers: { 'X-Expected-Login-Id': '7' },
  });
});

test('propagates API errors', async () => {
  const error = new Error('failed');

  request.mockRejectedValueOnce(error);
  await expect(listSkillLists(7)).rejects.toBe(error);
});
