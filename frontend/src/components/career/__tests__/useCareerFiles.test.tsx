import { act, renderHook, waitFor } from '@testing-library/react';
import { ApiError } from '../../../shared/api/apiRequest';
import {
  downloadCareerFile,
  listCareerFiles,
  reorderCareerFiles,
  uploadCareerFile,
} from '../../../shared/api/queries';
import { recheckSession, sessionGeneration } from '../../../shared/auth/sessionChanges';
import { useCareerFiles } from '../useCareerFiles';

jest.mock('../../../shared/api/queries', () => ({
  listCareerFiles: jest.fn(),
  reorderCareerFiles: jest.fn(),
  uploadCareerFile: jest.fn(),
  deleteCareerFile: jest.fn(),
  downloadCareerFile: jest.fn(),
}));

const files = [
  { id: 1, name: 'one.pdf', mime: 'application/pdf', size: 1, displayOrder: 0, revision: 1 },
  { id: 2, name: 'two.pdf', mime: 'application/pdf', size: 2, displayOrder: 1, revision: 3 },
];

beforeEach(() => {
  jest.resetAllMocks();
  (listCareerFiles as jest.Mock).mockResolvedValue(files);
});

it('uploads multiple files in sequence and refreshes the list', async () => {
  (uploadCareerFile as jest.Mock).mockResolvedValue(undefined);
  const { result } = renderHook(() => useCareerFiles('education', 7, 42));

  await waitFor(() => expect(result.current.busy).toBe(false));
  const first = new File(['a'], 'a.pdf', { type: 'application/pdf' });
  const second = new File(['b'], 'b.pdf', { type: 'application/pdf' });

  await act(async () => {
    await result.current.upload([first, second]);
  });
  expect(uploadCareerFile).toHaveBeenNthCalledWith(1, 'education', 7, first, 42);
  expect(uploadCareerFile).toHaveBeenNthCalledWith(2, 'education', 7, second, 42);
  expect(listCareerFiles).toHaveBeenCalledTimes(2);
});

it('binds upload and download to the supplied session', async () => {
  (uploadCareerFile as jest.Mock).mockResolvedValue(undefined);
  (downloadCareerFile as jest.Mock).mockResolvedValue(new Blob(['file']));
  const create = URL.createObjectURL;
  const revoke = URL.revokeObjectURL;

  URL.createObjectURL = jest.fn(() => 'blob:test');
  URL.revokeObjectURL = jest.fn();
  const click = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

  try {
    const { result } = renderHook(() => useCareerFiles('education', 7, 42, 'session'));

    await waitFor(() => expect(result.current.busy).toBe(false));
    const file = new File(['a'], 'a.pdf', { type: 'application/pdf' });

    await act(async () => {
      await result.current.upload([file]);
      await result.current.download(files[0]);
    });
    expect(uploadCareerFile).toHaveBeenCalledWith('education', 7, file, 42, 'session');
    expect(downloadCareerFile).toHaveBeenCalledWith('education', 7, 1, 42, 'session');
    expect(click).toHaveBeenCalledTimes(1);
  } finally {
    click.mockRestore();
    URL.createObjectURL = create;
    URL.revokeObjectURL = revoke;
  }
});

it('stops a multi-file upload after the verified session changes', async () => {
  let finish!: () => void;

  (uploadCareerFile as jest.Mock).mockImplementation(
    () => new Promise<void>((resolve) => (finish = resolve))
  );
  const generation = sessionGeneration();
  const { result } = renderHook(() => useCareerFiles('education', 7, 42, 'session', generation));

  await waitFor(() => expect(result.current.busy).toBe(false));
  await act(async () => {
    const pending = result.current.upload([
      new File(['a'], 'a.pdf', { type: 'application/pdf' }),
      new File(['b'], 'b.pdf', { type: 'application/pdf' }),
    ]);

    recheckSession();
    finish();
    await pending;
  });
  expect(uploadCareerFile).toHaveBeenCalledTimes(1);
});

it('reloads and reports a conflict when ordering stale files', async () => {
  (reorderCareerFiles as jest.Mock).mockRejectedValue(new ApiError(409, 'stale'));
  const { result } = renderHook(() => useCareerFiles('experience', 7, 42));

  await waitFor(() => expect(result.current.files).toHaveLength(2));
  act(() => result.current.move(0, 1));
  await waitFor(() => expect(result.current.error).toBe('conflict'));
  expect(reorderCareerFiles).toHaveBeenCalledWith('experience', 7, [files[1], files[0]], 42);
  expect(listCareerFiles).toHaveBeenCalledTimes(2);
});

it.each([
  ['backend.error.validation.fileTooLarge', 'fileTooLarge'],
  ['backend.error.validation.quotaExceeded', 'quotaExceeded'],
  ['unexpected', 'error'],
])('maps upload error %s to %s even if refresh fails', async (key, expected) => {
  (uploadCareerFile as jest.Mock).mockRejectedValue(new ApiError(413, key));
  (listCareerFiles as jest.Mock).mockResolvedValueOnce(files).mockRejectedValueOnce(new Error());
  const { result } = renderHook(() => useCareerFiles('education', 7, 42));

  await waitFor(() => expect(result.current.busy).toBe(false));
  await act(async () => {
    await result.current.upload([new File(['a'], 'a.pdf', { type: 'application/pdf' })]);
  });
  expect(result.current.error).toBe(expected);
});

it('rejects an oversized selection before uploading any file', async () => {
  const { result } = renderHook(() => useCareerFiles('education', 7, 42));

  await waitFor(() => expect(result.current.busy).toBe(false));
  await act(async () => {
    await result.current.upload([
      new File(['a'], 'small.pdf', { type: 'application/pdf' }),
      new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'large.pdf', { type: 'application/pdf' }),
    ]);
  });
  expect(result.current.error).toBe('fileTooLarge');
  expect(uploadCareerFile).not.toHaveBeenCalled();
});

it('allows a file exactly at the 5 MiB limit', async () => {
  (uploadCareerFile as jest.Mock).mockResolvedValue(undefined);
  const { result } = renderHook(() => useCareerFiles('education', 7, 42));

  await waitFor(() => expect(result.current.busy).toBe(false));
  await act(async () => {
    await result.current.upload([
      new File([new Uint8Array(5 * 1024 * 1024)], 'limit.pdf', { type: 'application/pdf' }),
    ]);
  });
  expect(uploadCareerFile).toHaveBeenCalledTimes(1);
  expect(result.current.error).toBeNull();
});

it('rejects unsupported files in a mixed selection before sending any', async () => {
  const { result } = renderHook(() => useCareerFiles('education', 7, 42));

  await waitFor(() => expect(result.current.busy).toBe(false));
  await act(async () => {
    await result.current.upload([
      new File(['pdf'], 'a.pdf', { type: 'application/pdf' }),
      new File(['<svg/>'], 'bad.svg', { type: 'image/svg+xml' }),
    ]);
  });
  expect(result.current.error).toBe('invalidType');
  expect(uploadCareerFile).not.toHaveBeenCalled();
});
