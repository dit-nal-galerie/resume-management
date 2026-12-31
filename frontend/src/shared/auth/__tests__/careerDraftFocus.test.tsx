import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import CareerEditor from '../../../components/career/CareerEditor';
import { ApiError, apiRequest } from '../../api/apiRequest';
import ProtectedSession from '../ProtectedSession';

jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
jest.mock('../../api/apiRequest', () => ({
  ...jest.requireActual('../../api/apiRequest'),
  apiRequest: jest.fn(),
}));

const sid = 'a'.repeat(43);
const entry = {
  id: 8,
  category: 'Schule' as const,
  institution: 'School',
  field_of_study: 'Math',
  qualification: 'Degree',
  start_date: '2020-01-01',
  end_date: null,
};
const mockRequest = apiRequest as jest.Mock;

function mount(onClose = jest.fn()) {
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <MemoryRouter initialEntries={['/career']}>
        <ProtectedSession>
          <div>Protected content</div>
          <CareerEditor type="education" category="Schule" entry={entry} onClose={onClose} />
        </ProtectedSession>
      </MemoryRouter>
    </QueryClientProvider>
  );

  return onClose;
}

beforeEach(() => {
  mockRequest.mockReset();
});

it('unmounts protected content and the draft portal on a session conflict during save', async () => {
  let resolveProfile!: (profile: { loginid: number; sid: string }) => void;
  const pending = new Promise<{ loginid: number; sid: string }>((resolve) => {
    resolveProfile = resolve;
  });
  let checks = 0;

  mockRequest.mockImplementation((path: string, options?: RequestInit) => {
    if (path === '/me') return ++checks === 1 ? Promise.resolve({ loginid: 5, sid }) : pending;
    if (path === '/me/education/8/files') return Promise.resolve({ files: [] });
    if (path === '/me/education/8' && options?.method === 'PUT')
      return Promise.reject(new ApiError(409, 'backend.error.conflict.sessionChanged'));
    throw new Error(`Unexpected request: ${path}`);
  });
  const close = mount();

  await screen.findByLabelText('career.fields.institution *');
  fireEvent.change(screen.getByLabelText('careerFiles.upload'), {
    target: { files: [new File(['x'], 'private.pdf', { type: 'application/pdf' })] },
  });
  fireEvent.click(screen.getByRole('button', { name: 'career.save' }));
  await waitFor(() => expect(checks).toBe(2));
  expect(screen.queryByText('Protected content')).not.toBeInTheDocument();
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(screen.queryByText('private.pdf')).not.toBeInTheDocument();
  expect(mockRequest.mock.calls.filter(([, options]) => options?.method)).toHaveLength(1);
  expect(close).not.toHaveBeenCalled();
  await act(async () => resolveProfile({ loginid: 5, sid }));
  expect(await screen.findByLabelText('career.fields.institution *')).toHaveValue('School');
  expect(screen.queryByText('private.pdf')).not.toBeInTheDocument();
  expect(mockRequest.mock.calls.filter(([, options]) => options?.method)).toHaveLength(1);
});

it('rechecks and unmounts the portal when initial file listing reports a session conflict', async () => {
  const pending = new Promise<{ loginid: number; sid: string }>(() => {});
  let checks = 0;

  mockRequest.mockImplementation((path: string) => {
    if (path === '/me') return ++checks === 1 ? Promise.resolve({ loginid: 5, sid }) : pending;
    if (path === '/me/education/8/files')
      return Promise.reject(new ApiError(409, 'backend.error.conflict.sessionChanged'));
    throw new Error(`Unexpected request: ${path}`);
  });
  mount();
  await waitFor(() => expect(checks).toBe(2));
  expect(screen.queryByText('Protected content')).not.toBeInTheDocument();
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(mockRequest.mock.calls.filter(([, options]) => options?.method)).toHaveLength(0);
});

it('ignores a stale session conflict from a save after a focus recheck has begun', async () => {
  let rejectSave!: (error: Error) => void;
  let resolveProfile!: (profile: { loginid: number; sid: string }) => void;
  const saving = new Promise<never>((_, reject) => {
    rejectSave = reject;
  });
  const pending = new Promise<{ loginid: number; sid: string }>((resolve) => {
    resolveProfile = resolve;
  });
  let checks = 0;

  mockRequest.mockImplementation((path: string, options?: RequestInit) => {
    if (path === '/me') return ++checks === 1 ? Promise.resolve({ loginid: 5, sid }) : pending;
    if (path === '/me/education/8/files') return Promise.resolve({ files: [] });
    if (path === '/me/education/8' && options?.method === 'PUT') return saving;
    throw new Error(`Unexpected request: ${path}`);
  });
  mount();
  await screen.findByLabelText('career.fields.institution *');
  fireEvent.click(screen.getByRole('button', { name: 'career.save' }));
  fireEvent.focus(window);
  await waitFor(() => expect(checks).toBe(2));
  await act(async () => rejectSave(new ApiError(409, 'backend.error.conflict.sessionChanged')));
  expect(checks).toBe(2);
  expect(mockRequest.mock.calls.filter(([, options]) => options?.method)).toHaveLength(1);
  await act(async () => resolveProfile({ loginid: 5, sid }));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(screen.queryByLabelText('career.fields.institution *')).not.toBeInTheDocument();
});

it('retains the real editor draft through same-session focus verification and forwards session headers on save', async () => {
  let resolveProfile!: (value: { loginid: number; sid: string }) => void;
  const pending = new Promise<{ loginid: number; sid: string }>((resolve) => {
    resolveProfile = resolve;
  });
  let checks = 0;

  mockRequest.mockImplementation((path: string, options: RequestInit) => {
    if (path === '/me') return ++checks === 1 ? Promise.resolve({ loginid: 5, sid }) : pending;
    if (path === '/me/education/8/files' && !options.method) return Promise.resolve({ files: [] });
    if (path === '/me/education/8' && options.method === 'PUT') return Promise.resolve({ entry });
    if (path === '/me/education/8/files' && options.method === 'POST')
      return Promise.resolve({
        file: {
          id: 9,
          name: 'draft.pdf',
          mime: 'application/pdf',
          size: 1,
          revision: 1,
          displayOrder: 0,
        },
      });
    throw new Error(`Unexpected request: ${path}`);
  });
  const close = mount();
  const institution = await screen.findByLabelText('career.fields.institution *');

  fireEvent.change(institution, { target: { value: 'Typed school' } });
  const file = new File(['x'], 'draft.pdf', { type: 'application/pdf' });

  fireEvent.change(screen.getByLabelText('careerFiles.upload'), { target: { files: [file] } });
  expect(screen.getByText('draft.pdf')).toBeVisible();
  fireEvent.focus(window);
  await waitFor(() => expect(institution).not.toBeVisible());
  expect(mockRequest.mock.calls.filter(([, options]) => options?.method)).toHaveLength(0);
  await act(async () => resolveProfile({ loginid: 5, sid }));
  expect(await screen.findByLabelText('career.fields.institution *')).toHaveValue('Typed school');
  expect(screen.getByText('draft.pdf')).toBeVisible();
  expect(mockRequest.mock.calls.filter(([, options]) => options?.method)).toHaveLength(0);
  fireEvent.click(screen.getByRole('button', { name: 'career.save' }));
  await waitFor(() => expect(close).toHaveBeenCalledTimes(1));
  const writes = mockRequest.mock.calls.filter(([, options]) => options?.method);

  expect(writes).toHaveLength(2);
  expect(writes[0][1].headers).toMatchObject({
    'X-Expected-Login-Id': '5',
    'X-Expected-Session-Id': sid,
  });
  expect(JSON.parse(writes[0][1].body)).toMatchObject({ institution: 'Typed school' });
  expect(writes[1][1].headers).toMatchObject({
    'X-Expected-Login-Id': '5',
    'X-Expected-Session-Id': sid,
  });
  expect(writes[1][1].body.get('file')).toEqual(file);
});

it('discards the actual editor draft when focus verifies a different session', async () => {
  let checks = 0;

  mockRequest.mockImplementation((path: string) => {
    if (path === '/me')
      return Promise.resolve({ loginid: 5, sid: ++checks === 1 ? sid : 'b'.repeat(43) });
    if (path === '/me/education/8/files') return Promise.resolve({ files: [] });
    throw new Error(`Unexpected request: ${path}`);
  });
  mount();
  fireEvent.change(await screen.findByLabelText('career.fields.institution *'), {
    target: { value: 'Private draft' },
  });
  fireEvent.change(screen.getByLabelText('careerFiles.upload'), {
    target: { files: [new File(['x'], 'private.pdf', { type: 'application/pdf' })] },
  });
  fireEvent.focus(window);
  await waitFor(() =>
    expect(screen.getByLabelText('career.fields.institution *')).toHaveValue('School')
  );
  expect(screen.queryByText('private.pdf')).not.toBeInTheDocument();
  expect(mockRequest.mock.calls.filter(([, options]) => options?.method)).toHaveLength(0);
});

it.each([true, false])(
  'keeps a file selected during focus verification only for the same session: %s',
  async (sameSession) => {
    let resolveProfile!: (profile: { loginid: number; sid: string }) => void;
    const pending = new Promise<{ loginid: number; sid: string }>((resolve) => {
      resolveProfile = resolve;
    });
    let checks = 0;

    mockRequest.mockImplementation((path: string) => {
      if (path === '/me') return ++checks === 1 ? Promise.resolve({ loginid: 5, sid }) : pending;
      if (path === '/me/education/8/files') return Promise.resolve({ files: [] });
      throw new Error(`Unexpected request: ${path}`);
    });
    mount();
    const input = await screen.findByLabelText('careerFiles.upload');
    const dialog = screen.getByRole('dialog');

    fireEvent.focus(window);
    await waitFor(() => expect(checks).toBe(2));
    expect(dialog).not.toBeVisible();
    expect((dialog.closest('#headlessui-portal-root') as HTMLElement).inert).toBe(true);
    fireEvent.change(input, {
      target: { files: [new File(['x'], 'selected.pdf', { type: 'application/pdf' })] },
    });
    expect(screen.queryByText('selected.pdf')).not.toBeInTheDocument();
    expect(mockRequest.mock.calls.filter(([, options]) => options?.method)).toHaveLength(0);
    await act(async () => resolveProfile({ loginid: 5, sid: sameSession ? sid : 'b'.repeat(43) }));
    await screen.findByLabelText('career.fields.institution *');
    if (sameSession) {
      expect(screen.getByRole('dialog')).toBe(dialog);
      expect(screen.getByText('selected.pdf')).toBeVisible();
    } else {
      expect(screen.queryByText('selected.pdf')).not.toBeInTheDocument();
    }
  }
);

it.each(['select', 'cancel'])(
  'preserves the editor without a focus request on picker %s, then rechecks later focus',
  async (result) => {
    let checks = 0;

    mockRequest.mockImplementation((path: string) => {
      if (path === '/me') {
        checks++;

        return Promise.resolve({ loginid: 5, sid });
      }
      if (path === '/me/education/8/files') return Promise.resolve({ files: [] });
      throw new Error(`Unexpected request: ${path}`);
    });
    mount();
    const institution = await screen.findByLabelText('career.fields.institution *');
    const input = screen.getByLabelText('careerFiles.upload');
    const dialog = screen.getByRole('dialog');

    fireEvent.change(institution, { target: { value: 'Unsubmitted' } });
    const before = mockRequest.mock.calls.length;

    fireEvent.click(input);
    fireEvent.focus(window);
    if (result === 'select') {
      fireEvent.change(input, {
        target: { files: [new File(['x'], 'selected.pdf', { type: 'application/pdf' })] },
      });
      expect(screen.getByText('selected.pdf')).toBeVisible();
    } else fireEvent(input, new Event('cancel'));
    expect(screen.getByRole('dialog')).toBe(dialog);
    expect(institution).toHaveValue('Unsubmitted');
    expect(mockRequest.mock.calls).toHaveLength(before);
    fireEvent.focus(window);
    await waitFor(() => expect(checks).toBe(2));
  }
);

it('does not suppress a delivered cross-tab change while the picker is open', async () => {
  let checks = 0;
  const pending = new Promise<never>(() => {});

  mockRequest.mockImplementation((path: string) => {
    if (path === '/me') return ++checks === 1 ? Promise.resolve({ loginid: 5, sid }) : pending;
    if (path === '/me/education/8/files') return Promise.resolve({ files: [] });
    throw new Error(`Unexpected request: ${path}`);
  });
  mount();
  const input = await screen.findByLabelText('careerFiles.upload');

  fireEvent.click(input);
  act(() => {
    window.dispatchEvent(
      new StorageEvent('storage', {
        key: 'resume-session-change',
        newValue: JSON.stringify({ id: 'picker-change', phase: 'start', nonce: 'picker-change:1' }),
      })
    );
  });
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(mockRequest.mock.calls.filter(([, options]) => options?.method)).toHaveLength(0);
  act(() => {
    window.dispatchEvent(
      new StorageEvent('storage', {
        key: 'resume-session-change',
        newValue: JSON.stringify({ id: 'picker-change', phase: 'end', nonce: 'picker-change:2' }),
      })
    );
  });
});

it('shows an ordinary data conflict without rechecking or redirecting as a session failure', async () => {
  let checks = 0;

  mockRequest.mockImplementation((path: string, options: RequestInit) => {
    if (path === '/me') {
      checks++;

      return Promise.resolve({ loginid: 5, sid });
    }
    if (path === '/me/education/8/files') return Promise.resolve({ files: [] });
    if (path === '/me/education/8' && options.method === 'PUT')
      return Promise.reject(new ApiError(409, 'backend.error.conflict.careerFileChanged'));
    throw new Error(`Unexpected request: ${path}`);
  });
  const close = mount();

  await screen.findByLabelText('career.fields.institution *');
  fireEvent.click(screen.getByRole('button', { name: 'career.save' }));
  expect(await screen.findByText('careerDraft.conflict')).toBeVisible();
  expect(screen.getByRole('dialog')).toBeVisible();
  expect(checks).toBe(1);
  expect(close).not.toHaveBeenCalled();
});

it('shows a known quota rejection after the confirmed update', async () => {
  mockRequest.mockImplementation((path: string, options: RequestInit) => {
    if (path === '/me') return Promise.resolve({ loginid: 5, sid });
    if (path === '/me/education/8/files' && !options.method) return Promise.resolve({ files: [] });
    if (path === '/me/education/8' && options.method === 'PUT') return Promise.resolve({ entry });
    if (path === '/me/education/8/files' && options.method === 'POST')
      return Promise.reject(new ApiError(413, 'backend.error.validation.quotaExceeded'));
    throw new Error(`Unexpected request: ${path}`);
  });
  mount();
  fireEvent.change(await screen.findByLabelText('careerFiles.upload'), {
    target: { files: [new File(['x'], 'selected.pdf', { type: 'application/pdf' })] },
  });
  fireEvent.click(screen.getByRole('button', { name: 'career.save' }));
  expect(await screen.findByText('careerDraft.rejectedBlocked')).toBeVisible();
  expect(screen.getByText('careerDraft.unconfirmedStep')).toBeVisible();
  expect(screen.getByText('careerFiles.quotaExceeded')).toBeVisible();
  expect(screen.getByRole('button', { name: 'career.save' })).toBeDisabled();
  expect(
    mockRequest.mock.calls.filter(([, options]) => options?.method).map(([path]) => path)
  ).toEqual(['/me/education/8', '/me/education/8/files']);
});
