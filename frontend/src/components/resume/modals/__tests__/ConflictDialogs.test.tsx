import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import i18n from 'utils/i18n/i18n';
import { ApiError } from '../../../../shared/api/apiRequest';
import { changeResumeStatus, getHistoryByResumeId } from '../../../../shared/api/queries';
import { resumesKeys } from '../../../../features/resumes/queryKeys';
import { StatusModal } from '../StatusModal';
import { HistoryModal } from '../HistoryModal';

jest.mock('../../../../features/dictionaries/hooks', () => {
  const states = [
    { stateid: 1, text: 'state.new' },
    { stateid: 2, text: 'state.sent' },
  ];

  return { useStates: () => ({ data: states }) };
});
jest.mock('../../../../shared/api/queries', () => ({
  changeResumeStatus: jest.fn(),
  getHistoryByResumeId: jest.fn().mockResolvedValue([]),
}));

const props = {
  isOpen: true,
  onClose: jest.fn(),
  onStatusChanged: jest.fn(),
  onStaleStatus: jest.fn(),
  resumeId: 1,
  refId: 1,
  resumeTitle: 'Application',
  currentStateId: 1,
};

const renderDialog = (Component: typeof StatusModal) => {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });

  client.setQueryData(resumesKeys.list(), [{ resumeId: 1, stateId: 1 }]);
  client.setQueryData(resumesKeys.byId(1, 1), { resumeId: 1, stateId: 1 });
  client.setQueryData(resumesKeys.history(1, 1), [{ status: 'old' }]);
  render(
    <QueryClientProvider client={client}>
      <Component {...props} />
    </QueryClientProvider>
  );

  return client;
};

describe.each([
  ['status', StatusModal],
  ['history', HistoryModal],
] as const)('%s dialog', (_name, Component) => {
  beforeEach(() => {
    jest.clearAllMocks();
    (getHistoryByResumeId as jest.Mock).mockReset().mockResolvedValue([]);
  });

  it.each([
    ['de', 409, 'backend.error.conflict.ambiguousProfile'],
    ['en', 409, 'backend.error.conflict.ambiguousProfile'],
    ['de', 409, 'backend.error.conflict.statusChanged'],
    ['en', 409, 'backend.error.conflict.statusChanged'],
    ['de', 409, 'backend.error.conflict.statusOutOfSync'],
    ['en', 409, 'backend.error.conflict.statusOutOfSync'],
    ['de', 500, 'backend.error.database'],
    ['en', 500, 'backend.error.database'],
    ['de', 400, 'backend.error.conflict.statusAlreadySet'],
    ['en', 400, 'backend.error.conflict.statusAlreadySet'],
    ['de', 400, 'backend.error.validation.invalidState'],
    ['en', 400, 'backend.error.validation.invalidState'],
  ])('reports %s %i %s without closing or retrying', async (language, status, key) => {
    await i18n.changeLanguage(language);
    const alertSpy = jest.spyOn(window, 'alert').mockImplementation(() => undefined);
    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined);

    (changeResumeStatus as jest.Mock).mockRejectedValueOnce(new ApiError(status, key));
    const client = renderDialog(Component);

    fireEvent.change(await screen.findByRole('combobox'), { target: { value: '2' } });
    const buttonName =
      Component === StatusModal ? i18n.t('statusModal.changeStatus') : i18n.t('resume.edit.title');

    fireEvent.click(screen.getByRole('button', { name: buttonName }));
    if (key === 'backend.error.conflict.statusChanged') {
      expect(await screen.findByRole('alert')).toHaveTextContent(i18n.t(key));
      expect(props.onStaleStatus).toHaveBeenCalledTimes(1);
      expect(screen.getByRole('button', { name: buttonName })).toBeDisabled();
    } else {
      await waitFor(() => expect(alertSpy).toHaveBeenCalledWith(i18n.t(key)));
      expect(props.onStaleStatus).not.toHaveBeenCalled();
      expect(
        screen.queryByRole('button', { name: i18n.t('resumeStatusRecovery.reload') })
      ).not.toBeInTheDocument();
    }
    expect(props.onClose).not.toHaveBeenCalled();
    expect(props.onStatusChanged).not.toHaveBeenCalled();
    expect(changeResumeStatus).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('combobox')).toHaveValue('2');
    if (key === 'backend.error.conflict.statusChanged') {
      expect(client.getQueryData(resumesKeys.byId(1, 1))).toBeUndefined();
      expect(client.getQueryData(resumesKeys.history(1, 1))).toBeUndefined();
      expect(client.getQueryState(resumesKeys.list())?.isInvalidated).toBe(true);
    } else {
      expect(client.getQueryData(resumesKeys.byId(1, 1))).toEqual({ resumeId: 1, stateId: 1 });
      expect(client.getQueryData(resumesKeys.history(1, 1))).toEqual([{ status: 'old' }]);
      expect(client.getQueryState(resumesKeys.list())?.isInvalidated).toBe(false);
    }
    alertSpy.mockRestore();
    errorSpy.mockRestore();
  });

  it('notifies and refreshes the cache on JSON success', async () => {
    (changeResumeStatus as jest.Mock).mockResolvedValueOnce({
      success: true,
      message: 'backend.success.status.changed',
      stateId: 2,
    });
    const client = renderDialog(Component);

    fireEvent.change(await screen.findByRole('combobox'), { target: { value: '2' } });
    const buttonName =
      Component === StatusModal ? i18n.t('statusModal.changeStatus') : i18n.t('resume.edit.title');

    fireEvent.click(screen.getByRole('button', { name: buttonName }));
    await waitFor(() => expect(props.onStatusChanged).toHaveBeenCalledTimes(1));
    if (Component === StatusModal) {
      expect(props.onClose).toHaveBeenCalledTimes(1);
    } else {
      expect(props.onClose).not.toHaveBeenCalled();
      await waitFor(() => expect(getHistoryByResumeId).toHaveBeenCalledTimes(2));
      expect(screen.getByRole('status')).toHaveTextContent(i18n.t('state.sent'));
    }
    expect(props.onStatusChanged).toHaveBeenCalledTimes(1);
    expect(changeResumeStatus).toHaveBeenCalledWith({
      resumeId: 1,
      stateId: 2,
      expectedStateId: 1,
      date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
    });
    expect(client.getQueryState(resumesKeys.list())?.isInvalidated).toBe(true);
    expect(client.getQueryData(resumesKeys.byId(1, 1))).toBeUndefined();
    expect(client.getQueryData(resumesKeys.history(1, 1))).toBeUndefined();
  });

  it('keeps the original input and requires explicit reload after a stale submission', async () => {
    await i18n.changeLanguage('de');
    const alertSpy = jest.spyOn(window, 'alert').mockImplementation(() => undefined);
    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
    const conflict = new ApiError(409, 'backend.error.conflict.statusChanged');

    client.setQueryData(resumesKeys.byId(1, 1), { resumeId: 1, stateId: 1 });
    (changeResumeStatus as jest.Mock).mockRejectedValueOnce(conflict);
    const view = render(
      <QueryClientProvider client={client}>
        <Component {...props} />
      </QueryClientProvider>
    );

    fireEvent.change(await screen.findByRole('combobox'), { target: { value: '2' } });
    const date = screen.getByRole('textbox') as HTMLInputElement;
    const originalDate = date.value;
    const buttonName =
      Component === StatusModal ? i18n.t('statusModal.changeStatus') : i18n.t('resume.edit.title');

    fireEvent.click(screen.getByRole('button', { name: buttonName }));
    await screen.findByRole('alert');
    view.rerender(
      <QueryClientProvider client={client}>
        <Component {...props} currentStateId={2} />
      </QueryClientProvider>
    );
    expect(screen.getByRole('combobox')).toHaveValue('2');
    expect(screen.getByRole('textbox')).toHaveValue(originalDate);
    expect(screen.getByRole('button', { name: buttonName })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: buttonName }));
    expect(changeResumeStatus).toHaveBeenCalledTimes(1);
    for (const [payload] of (changeResumeStatus as jest.Mock).mock.calls) {
      expect(payload).toEqual({
        resumeId: 1,
        stateId: 2,
        expectedStateId: 1,
        date: expect.any(String),
      });
    }
    const confirmSpy = jest.spyOn(window, 'confirm').mockReturnValue(false);

    fireEvent.click(screen.getByRole('button', { name: i18n.t('resumeStatusRecovery.reload') }));
    expect(confirmSpy).toHaveBeenCalledWith(i18n.t('resumeStatusRecovery.confirm'));
    expect(screen.getByRole('combobox')).toHaveValue('2');
    confirmSpy.mockRestore();
    expect(props.onClose).not.toHaveBeenCalled();
    expect(props.onStatusChanged).not.toHaveBeenCalled();
    expect(client.getQueryData(resumesKeys.byId(1, 1))).toBeUndefined();
    alertSpy.mockRestore();
    errorSpy.mockRestore();
  });

  it('prevents duplicate submissions while a request is pending', async () => {
    await i18n.changeLanguage('de');
    let reject!: (reason: Error) => void;
    const alertSpy = jest.spyOn(window, 'alert').mockImplementation(() => undefined);
    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined);

    (changeResumeStatus as jest.Mock).mockReturnValueOnce(
      new Promise((_, fail) => {
        reject = fail;
      })
    );
    renderDialog(Component);
    fireEvent.change(await screen.findByRole('combobox'), { target: { value: '2' } });
    const buttonName =
      Component === StatusModal ? i18n.t('statusModal.changeStatus') : i18n.t('resume.edit.title');
    const button = screen.getByRole('button', { name: buttonName });

    act(() => {
      fireEvent.click(button);
      fireEvent.click(button);
    });
    await waitFor(() => expect(changeResumeStatus).toHaveBeenCalledTimes(1));
    const pending = screen.getByRole('button', { name: i18n.t('common.saving') });

    expect(pending).toBeDisabled();
    expect(pending).toHaveAttribute('aria-busy', 'true');
    await act(async () => reject(new ApiError(400, 'backend.error.validation.invalidState')));
    await waitFor(() =>
      expect(alertSpy).toHaveBeenCalledWith(i18n.t('backend.error.validation.invalidState'))
    );
    expect(screen.getByRole('button', { name: buttonName })).toBeEnabled();
    expect(screen.getByRole('combobox')).toHaveValue('2');
    alertSpy.mockRestore();
    errorSpy.mockRestore();
  });

  it('disables the chosen status and date until delayed success completes', async () => {
    await i18n.changeLanguage('de');
    let resolve!: (value: { success: boolean; stateId: number }) => void;

    (changeResumeStatus as jest.Mock).mockReturnValueOnce(
      new Promise((done) => {
        resolve = done;
      })
    );
    renderDialog(Component);
    const select = await screen.findByRole('combobox');
    const date = screen.getByRole('textbox');

    fireEvent.change(select, { target: { value: '2' } });
    const buttonName =
      Component === StatusModal ? i18n.t('statusModal.changeStatus') : i18n.t('resume.edit.title');

    fireEvent.click(screen.getByRole('button', { name: buttonName }));
    await waitFor(() => expect(changeResumeStatus).toHaveBeenCalledTimes(1));
    expect(select).toBeDisabled();
    expect(date).toBeDisabled();
    expect(screen.getByRole('status')).toHaveTextContent(i18n.t('common.saving'));
    await act(async () => resolve({ success: true, stateId: 2 }));
    await waitFor(() => expect(props.onStatusChanged).toHaveBeenCalledTimes(1));
    expect(changeResumeStatus).toHaveBeenCalledWith(
      expect.objectContaining({ stateId: 2, expectedStateId: 1 })
    );
  });
});

it('disables history retry during a status mutation and enables it after mutation failure', async () => {
  await i18n.changeLanguage('de');
  const alertSpy = jest.spyOn(window, 'alert').mockImplementation(() => undefined);
  const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
  const history = getHistoryByResumeId as jest.Mock;
  let rejectMutation!: (error: Error) => void;

  history
    .mockReset()
    .mockRejectedValueOnce(new Error('history offline'))
    .mockResolvedValueOnce([{ status: 'state.sent', date: '2026-01-02' }]);
  (changeResumeStatus as jest.Mock).mockReset().mockReturnValueOnce(
    new Promise((_, reject) => {
      rejectMutation = reject;
    })
  );
  renderDialog(HistoryModal);
  expect(await screen.findByText(i18n.t('api.error.history_fetch_failed'))).toBeInTheDocument();
  const retry = screen.getByRole('button', { name: i18n.t('errorBoundary.retry') });

  expect(retry).toBeEnabled();
  fireEvent.change(screen.getByRole('combobox'), { target: { value: '2' } });
  fireEvent.click(screen.getByRole('button', { name: i18n.t('resume.edit.title') }));
  await waitFor(() => expect(changeResumeStatus).toHaveBeenCalledTimes(1));
  expect(retry).toBeDisabled();
  fireEvent.click(retry);
  expect(history).toHaveBeenCalledTimes(1);
  await act(async () => rejectMutation(new ApiError(400, 'backend.error.validation.invalidState')));
  await waitFor(() =>
    expect(alertSpy).toHaveBeenCalledWith(i18n.t('backend.error.validation.invalidState'))
  );
  expect(retry).toBeEnabled();
  fireEvent.click(retry);
  await waitFor(() => expect(history).toHaveBeenCalledTimes(2));
  expect(await screen.findByText(new Date('2026-01-02').toLocaleDateString())).toBeInTheDocument();
  history.mockReset().mockResolvedValue([]);
  alertSpy.mockRestore();
  errorSpy.mockRestore();
});

it('ignores a late failure of an older history request after a successful refresh', async () => {
  await i18n.changeLanguage('de');
  const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
  const history = getHistoryByResumeId as jest.Mock;
  let rejectOld!: (reason: Error) => void;

  history
    .mockReset()
    .mockReturnValueOnce(
      new Promise((_, reject) => {
        rejectOld = reject;
      })
    )
    .mockResolvedValueOnce([{ status: 'state.sent', date: '2026-01-02' }]);
  (changeResumeStatus as jest.Mock).mockRejectedValueOnce(
    new ApiError(409, 'backend.error.conflict.statusChanged')
  );
  renderDialog(HistoryModal);
  await waitFor(() => expect(history).toHaveBeenCalledTimes(1));
  fireEvent.change(screen.getByRole('combobox'), { target: { value: '2' } });
  fireEvent.click(screen.getByRole('button', { name: i18n.t('resume.edit.title') }));
  expect(await screen.findByText(new Date('2026-01-02').toLocaleDateString())).toBeInTheDocument();
  await act(async () => rejectOld(new Error('late failure')));
  expect(screen.queryByText(i18n.t('api.error.history_fetch_failed'))).not.toBeInTheDocument();
  expect(screen.getByText(new Date('2026-01-02').toLocaleDateString())).toBeInTheDocument();
  expect(screen.getByRole('combobox')).toHaveValue('2');
  history.mockReset().mockResolvedValue([]);
  errorSpy.mockRestore();
});

it('on stale history conflict ignores an older pending response and exposes refetch errors and retry', async () => {
  await i18n.changeLanguage('de');
  const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
  const history = getHistoryByResumeId as jest.Mock;
  let resolveOld!: (entries: unknown[]) => void;
  let rejectFresh!: (error: Error) => void;

  history
    .mockReset()
    .mockReturnValueOnce(
      new Promise((resolve) => {
        resolveOld = resolve;
      })
    )
    .mockReturnValueOnce(
      new Promise((_, reject) => {
        rejectFresh = reject;
      })
    )
    .mockResolvedValueOnce([{ status: 'state.sent', date: '2026-01-02' }]);
  (changeResumeStatus as jest.Mock).mockRejectedValueOnce(
    new ApiError(409, 'backend.error.conflict.statusChanged')
  );
  renderDialog(HistoryModal);
  await waitFor(() => expect(history).toHaveBeenCalledTimes(1));
  fireEvent.change(screen.getByRole('combobox'), { target: { value: '2' } });
  fireEvent.click(screen.getByRole('button', { name: i18n.t('resume.edit.title') }));
  await waitFor(() => expect(history).toHaveBeenCalledTimes(2));
  await act(async () => resolveOld([{ status: 'state.new', date: '2026-01-01' }]));
  expect(screen.queryByRole('cell', { name: i18n.t('state.new') })).not.toBeInTheDocument();
  await act(async () => rejectFresh(new Error('offline')));
  expect(await screen.findByText(i18n.t('api.error.history_fetch_failed'))).toBeInTheDocument();
  expect(screen.getByRole('combobox')).toHaveValue('2');
  expect(screen.queryByRole('cell', { name: i18n.t('state.new') })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: i18n.t('errorBoundary.retry') }));
  await waitFor(() => expect(history).toHaveBeenCalledTimes(3));
  expect(await screen.findByText(new Date('2026-01-02').toLocaleDateString())).toBeInTheDocument();
  expect(screen.getByRole('combobox')).toHaveValue('2');
  history.mockReset().mockResolvedValue([]);
  errorSpy.mockRestore();
});

it('clears already displayed history while refreshing after a stale conflict', async () => {
  await i18n.changeLanguage('de');
  const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
  const history = getHistoryByResumeId as jest.Mock;
  let resolveFresh!: (entries: unknown[]) => void;
  const oldDate = new Date('2026-01-01').toLocaleDateString();

  history
    .mockReset()
    .mockResolvedValueOnce([{ status: 'state.new', date: '2026-01-01' }])
    .mockReturnValueOnce(
      new Promise((resolve) => {
        resolveFresh = resolve;
      })
    );
  (changeResumeStatus as jest.Mock).mockRejectedValueOnce(
    new ApiError(409, 'backend.error.conflict.statusChanged')
  );
  renderDialog(HistoryModal);
  expect(await screen.findByText(oldDate)).toBeInTheDocument();
  fireEvent.change(screen.getByRole('combobox'), { target: { value: '2' } });
  fireEvent.click(screen.getByRole('button', { name: i18n.t('resume.edit.title') }));
  await waitFor(() => expect(history).toHaveBeenCalledTimes(2));
  expect(screen.queryByText(oldDate)).not.toBeInTheDocument();
  expect(screen.getByRole('combobox')).toHaveValue('2');
  await act(async () => resolveFresh([{ status: 'state.sent', date: '2026-01-02' }]));
  expect(await screen.findByText(new Date('2026-01-02').toLocaleDateString())).toBeInTheDocument();
  history.mockReset().mockResolvedValue([]);
  errorSpy.mockRestore();
});

it.each([true, false])('history refetch after status success, succeeds=%s', async (success) => {
  await i18n.changeLanguage('de');
  const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
  const getHistory = getHistoryByResumeId as jest.Mock;

  getHistory.mockReset();
  getHistory.mockResolvedValueOnce([{ status: 'state.new', date: '2026-01-01' }]);
  if (success) {
    getHistory.mockResolvedValueOnce([{ status: 'state.sent', date: '2026-01-02' }]);
  } else {
    getHistory.mockRejectedValueOnce(new Error('offline'));
  }
  (changeResumeStatus as jest.Mock).mockReset();
  (changeResumeStatus as jest.Mock).mockResolvedValueOnce({ success: true, stateId: 2 });
  renderDialog(HistoryModal);
  expect(await screen.findByText(i18n.t('state.new'))).toBeInTheDocument();
  fireEvent.change(screen.getByRole('combobox'), { target: { value: '2' } });
  fireEvent.click(screen.getByRole('button', { name: i18n.t('resume.edit.title') }));
  await waitFor(() => expect(getHistory).toHaveBeenCalledTimes(2));
  expect(await screen.findByRole('status')).toHaveTextContent(i18n.t('state.sent'));
  if (success) {
    expect(
      await screen.findByText(new Date('2026-01-02').toLocaleDateString())
    ).toBeInTheDocument();
  } else {
    expect(await screen.findByRole('alert')).toHaveTextContent(
      i18n.t('api.error.history_fetch_failed')
    );
    expect(screen.queryByText(i18n.t('state.new'))).not.toBeInTheDocument();
    expect(screen.queryByText(i18n.t('resume.history.noHistory'))).not.toBeInTheDocument();
  }
  getHistory.mockReset();
  getHistory.mockResolvedValue([]);
  errorSpy.mockRestore();
});

it('provides a safe profile recovery message in both locales', () => {
  const key = 'backend.error.conflict.ambiguousProfile';

  expect(i18n.getFixedT('de')(key)).toMatch(/vorübergehend gesperrt.*Support.*Profil prüfen/);
  expect(i18n.getFixedT('en')(key)).toMatch(/temporarily blocked.*support.*profile checked/);
});

it('explains status history inconsistency and recommends support in both locales', () => {
  const key = 'backend.error.conflict.statusOutOfSync';

  expect(i18n.getFixedT('de')(key)).toMatch(/status.*Verlauf.*nicht überein.*gesperrt.*Support/i);
  expect(i18n.getFixedT('en')(key)).toMatch(/status.*history.*do not match.*blocked.*support/i);
});

it('asks for a refresh, not support, on concurrent status changes in both locales', () => {
  const key = 'backend.error.conflict.statusChanged';
  const de = i18n.getFixedT('de')(key);
  const en = i18n.getFixedT('en')(key);

  expect(de).toMatch(/Status.*geändert.*aktualisieren.*Bewerbung.*prüfen/);
  expect(en).toMatch(/status changed.*refresh the application.*review/);
  expect(de).not.toMatch(/Support/i);
  expect(en).not.toMatch(/support/i);
});

it('translates database errors without exposing the key in both locales', () => {
  const key = 'backend.error.database';

  expect(i18n.getFixedT('de')(key)).toMatch(/Fehler.*später erneut/);
  expect(i18n.getFixedT('en')(key)).toMatch(/error.*try again later/);
});

it('translates invalid status validation in both locales', () => {
  const key = 'backend.error.validation.invalidState';

  expect(i18n.getFixedT('de')(key)).toMatch(/Status.*ungültig/);
  expect(i18n.getFixedT('en')(key)).toMatch(/status.*invalid/);
});
