import { apiRequest, ApiError } from '../apiRequest';
import {
  deleteCareerFile,
  downloadCareerFile,
  listCareerFiles,
  reorderCareerFiles,
  uploadCareerFile,
} from '../queries';

jest.mock('../apiRequest', () => {
  const actual = jest.requireActual('../apiRequest');

  return { ...actual, apiRequest: jest.fn() };
});

const request = apiRequest as jest.Mock;
const sid = 'a'.repeat(43);
const file = {
  id: 1,
  name: 'one.pdf',
  mime: 'application/pdf',
  size: 1,
  displayOrder: 0,
  revision: 1,
};

beforeEach(() => {
  request.mockReset();
  request.mockResolvedValue({ files: [file], file });
});

it.each(['education', 'experience'] as const)(
  'binds %s draft file requests to the original sid',
  async (type) => {
    await listCareerFiles(type, 2, 5, sid);
    await uploadCareerFile(type, 2, new File(['x'], 'new.pdf'), 5, sid);
    await deleteCareerFile(type, 2, 1, 5, [file], sid);
    await reorderCareerFiles(type, 2, [file], 5, sid);
    await downloadCareerFile(type, 2, 1, 5, sid);
    expect(request).toHaveBeenCalledTimes(5);
    for (const [, options] of request.mock.calls) {
      expect(options.headers['X-Expected-Session-Id']).toBe(sid);
    }
    expect(request).toHaveBeenLastCalledWith(
      `/me/${type}/2/files/1`,
      expect.objectContaining({
        responseType: 'blob',
        headers: { 'X-Expected-Login-Id': '5', 'X-Expected-Session-Id': sid },
      })
    );
  }
);

it('propagates a session conflict rather than treating it as success', async () => {
  request.mockRejectedValue(new ApiError(409, 'backend.error.conflict.sessionChanged'));
  await expect(
    uploadCareerFile('education', 2, new File(['x'], 'new.pdf'), 5, sid)
  ).rejects.toMatchObject({ status: 409 });
});
