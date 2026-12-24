// src/components/resume/__tests__/ResumeEditContainer.test.tsx
// S-05: ResumeEditContainer lädt die Status-Liste über den Wörterbuch-Cache
// useStates() statt eines direkten getStates()-Aufrufs (inkl. Fehlerpfad).

import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

import ResumeEditContainer from '../ResumeEditContainer';
import i18n from 'utils/i18n/i18n';
import { getResumeById, getStates, updateOrCreateResume } from '../../../shared/api/queries';
import { ApiError } from '../../../shared/api/apiRequest';
import { resumesKeys } from '../../../features/resumes/queryKeys';

jest.mock('../../../shared/api/queries', () => ({
  __esModule: true,
  getStates: jest.fn(),
  getAnrede: jest.fn().mockResolvedValue([]),
  getCompanies: jest.fn().mockResolvedValue([]),
  getContacts: jest.fn().mockResolvedValue([]),
  updateOrCreateResume: jest.fn().mockResolvedValue({}),
  getResumeById: jest.fn().mockResolvedValue(null),
  getHistoryByResumeId: jest.fn().mockResolvedValue([]),
  changeResumeStatus: jest.fn().mockResolvedValue({ success: true }),
  getUserAnredeAndName: jest.fn().mockResolvedValue({ name: '', anredeText: '' }),
  logout: jest.fn().mockResolvedValue(undefined),
}));

const mockGetStates = getStates as jest.Mock;

const renderContainer = (
  id = 0,
  client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
) => {
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[`/resume/${id}`]}>
        <Routes>
          <Route path="/resume/:resumeId" element={<ResumeEditContainer initial={null} />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );
};

describe('ResumeEditContainer (S-05 Dictionary-Cache)', () => {
  beforeAll(async () => {
    await i18n.changeLanguage('de');
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('rendert das Bewerbungsformular und füllt die Status-Optionen aus useStates()', async () => {
    mockGetStates.mockResolvedValue([{ stateid: 1, text: 'state.new' }]);

    renderContainer();

    expect(await screen.findByLabelText(i18n.t('resumeEdit.position'))).toBeInTheDocument();

    const select = screen.getByLabelText(i18n.t('common.status')) as HTMLSelectElement;

    // Platzhalter + 1 Status aus dem Wörterbuch-Cache
    await waitFor(() => expect(select.options.length).toBe(2));
    expect(select.options[1].value).toBe('1');
    expect(mockGetStates).toHaveBeenCalledTimes(1);
  });

  it('loggt einen Wörterbuch-Fehler und rendert das Formular weiter', async () => {
    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined);

    mockGetStates.mockRejectedValue(new Error('offline'));

    renderContainer();

    expect(await screen.findByLabelText(i18n.t('resumeEdit.position'))).toBeInTheDocument();
    await waitFor(() =>
      expect(errorSpy).toHaveBeenCalledWith('getStates failed:', expect.any(Error))
    );

    errorSpy.mockRestore();
  });

  it.each([
    ['backend.error.conflict.ambiguousProfile', 'backend.error.conflict.ambiguousProfile'],
    ['backend.error.conflict.statusAlreadySet', 'resumeEdit.saveError'],
  ])('zeigt beim Speichern den passenden Fehler für %s', async (key, expected) => {
    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined);

    mockGetStates.mockResolvedValue([]);
    (updateOrCreateResume as jest.Mock).mockRejectedValueOnce(new ApiError(409, key));
    renderContainer();
    fireEvent.change(await screen.findByLabelText(i18n.t('resumeEdit.position')), {
      target: { value: 'Developer' },
    });
    fireEvent.click(screen.getByRole('button', { name: i18n.t('common.save') }));
    expect(await screen.findByText(i18n.t(expected))).toBeInTheDocument();
    errorSpy.mockRestore();
  });

  it('zeigt den Profilkonflikt auch beim Bearbeiten', async () => {
    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined);

    mockGetStates.mockResolvedValue([]);
    (getResumeById as jest.Mock).mockResolvedValueOnce({
      resumeId: 7,
      ref: 0,
      position: 'Developer',
      stateId: 0,
      company: null,
      recrutingCompany: null,
      contactCompany: null,
      contactRecrutingCompany: null,
    });
    (updateOrCreateResume as jest.Mock).mockRejectedValueOnce(
      new ApiError(409, 'backend.error.conflict.ambiguousProfile')
    );
    renderContainer(7);
    await screen.findByDisplayValue('Developer');
    fireEvent.click(screen.getByRole('button', { name: i18n.t('common.save') }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      i18n.t('backend.error.conflict.ambiguousProfile')
    );
    errorSpy.mockRestore();
  });

  it.each([
    ['unverändert', '1', 1],
    ['geändert', '2', 2],
  ])(
    'sendet beim Bearbeiten den geladenen Baseline-Status und den %s Status',
    async (_, selected, stateId) => {
      const alertSpy = jest.spyOn(window, 'alert').mockImplementation(() => undefined);

      mockGetStates.mockResolvedValue([
        { stateid: 1, text: 'state.new' },
        { stateid: 2, text: 'state.sent' },
      ]);
      (getResumeById as jest.Mock).mockResolvedValueOnce({
        resumeId: 7,
        ref: 0,
        position: 'Developer',
        stateId: 1,
        link: '',
        comment: '',
        created: '',
        company: null,
        recrutingCompany: null,
        contactCompany: null,
        contactRecrutingCompany: null,
      });
      (updateOrCreateResume as jest.Mock).mockResolvedValueOnce({ success: true });
      renderContainer(7);
      await screen.findByDisplayValue('Developer');
      const status = await screen.findByLabelText(i18n.t('common.status'));

      await waitFor(() =>
        expect(screen.getByRole('option', { name: i18n.t('state.sent') })).toBeInTheDocument()
      );
      fireEvent.change(status, { target: { value: selected } });
      fireEvent.change(screen.getByLabelText(i18n.t('resumeEdit.position')), {
        target: { value: 'Senior Developer' },
      });
      fireEvent.click(screen.getByRole('button', { name: i18n.t('common.save') }));
      await waitFor(() =>
        expect(updateOrCreateResume).toHaveBeenCalledWith(
          expect.objectContaining({
            resumeId: 7,
            position: 'Senior Developer',
            stateId,
            expectedStateId: 1,
          })
        )
      );
      alertSpy.mockRestore();
    }
  );

  it.each([
    'backend.error.conflict.statusChanged',
    'backend.error.conflict.statusOutOfSync',
    'backend.error.conflict.ambiguousProfile',
  ])('zeigt %s ohne erneuten Versuch oder Navigation', async (key) => {
    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const alertSpy = jest.spyOn(window, 'alert').mockImplementation(() => undefined);

    mockGetStates.mockResolvedValue([
      { stateid: 1, text: 'state.new' },
      { stateid: 2, text: 'state.sent' },
    ]);
    (getResumeById as jest.Mock).mockResolvedValueOnce({
      resumeId: 7,
      ref: 0,
      position: 'Developer',
      stateId: 1,
      link: '',
      comment: '',
      created: '',
      company: null,
      recrutingCompany: null,
      contactCompany: null,
      contactRecrutingCompany: null,
    });
    (updateOrCreateResume as jest.Mock).mockRejectedValueOnce(new ApiError(409, key));
    renderContainer(7);
    await screen.findByDisplayValue('Developer');
    await waitFor(() =>
      expect(screen.getByRole('option', { name: i18n.t('state.sent') })).toBeInTheDocument()
    );
    fireEvent.change(screen.getByLabelText(i18n.t('common.status')), { target: { value: '2' } });
    fireEvent.change(screen.getByLabelText(i18n.t('resumeEdit.position')), {
      target: { value: 'Senior Developer' },
    });
    fireEvent.click(screen.getByRole('button', { name: i18n.t('common.save') }));
    expect(await screen.findByRole('alert')).toHaveTextContent(i18n.t(key));
    expect(screen.getByDisplayValue('Senior Developer')).toBeInTheDocument();
    expect(screen.getByLabelText(i18n.t('common.status'))).toHaveValue('2');
    if (key === 'backend.error.conflict.statusChanged') {
      expect(screen.getByRole('button', { name: i18n.t('common.save') })).toBeDisabled();
      const confirmSpy = jest.spyOn(window, 'confirm').mockReturnValue(false);

      fireEvent.click(screen.getByRole('button', { name: i18n.t('resumeStatusRecovery.reload') }));
      expect(confirmSpy).toHaveBeenCalledWith(i18n.t('resumeStatusRecovery.confirm'));
      expect(screen.getByDisplayValue('Senior Developer')).toBeInTheDocument();
      confirmSpy.mockRestore();
    } else {
      expect(
        screen.queryByRole('button', { name: i18n.t('resumeStatusRecovery.reload') })
      ).not.toBeInTheDocument();
    }
    expect(updateOrCreateResume).toHaveBeenCalledTimes(1);
    expect(alertSpy).not.toHaveBeenCalled();
    errorSpy.mockRestore();
    alertSpy.mockRestore();
  });

  it('sendet beim Anlegen keinen Baseline-Status', async () => {
    const alertSpy = jest.spyOn(window, 'alert').mockImplementation(() => undefined);

    mockGetStates.mockResolvedValue([{ stateid: 1, text: 'state.new' }]);
    (updateOrCreateResume as jest.Mock).mockResolvedValueOnce({ success: true });
    renderContainer();
    fireEvent.change(await screen.findByLabelText(i18n.t('resumeEdit.position')), {
      target: { value: 'Developer' },
    });
    await waitFor(() =>
      expect(screen.getByRole('option', { name: i18n.t('state.new') })).toBeInTheDocument()
    );
    fireEvent.change(screen.getByLabelText(i18n.t('common.status')), { target: { value: '1' } });
    fireEvent.click(screen.getByRole('button', { name: i18n.t('common.save') }));
    await waitFor(() => expect(updateOrCreateResume).toHaveBeenCalledTimes(1));
    const payload = (updateOrCreateResume as jest.Mock).mock.calls[0][0];

    expect(payload).toMatchObject({ resumeId: 0, stateId: 1 });
    expect(payload).not.toHaveProperty('expectedStateId');
    alertSpy.mockRestore();
  });

  it('blockiert doppelte Speicheranfragen synchron und gibt bei Fehler das Formular wieder frei', async () => {
    let reject!: (error: Error) => void;
    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined);

    mockGetStates.mockResolvedValue([]);
    (updateOrCreateResume as jest.Mock).mockReturnValueOnce(
      new Promise((_, fail) => {
        reject = fail;
      })
    );
    renderContainer();
    fireEvent.change(await screen.findByLabelText(i18n.t('resumeEdit.position')), {
      target: { value: 'Developer' },
    });
    const button = screen.getByRole('button', { name: i18n.t('common.save') });

    act(() => {
      fireEvent.click(button);
      fireEvent.click(button);
    });
    await waitFor(() => expect(updateOrCreateResume).toHaveBeenCalledTimes(1));
    const pending = screen.getByRole('button', { name: i18n.t('common.saving') });

    expect(pending).toBeDisabled();
    expect(pending).toHaveAttribute('aria-busy', 'true');
    await act(async () => reject(new Error('offline')));
    expect(await screen.findByRole('alert')).toHaveTextContent(i18n.t('resumeEdit.saveError'));
    expect(screen.getByRole('button', { name: i18n.t('common.save') })).toBeEnabled();
    expect(screen.getByDisplayValue('Developer')).toBeInTheDocument();
    errorSpy.mockRestore();
  });

  it('sperrt sämtliche Bearbeitungsfelder bis zum verspäteten Erfolg', async () => {
    let resolve!: (value: { success: boolean; resumeId: number; stateId: number }) => void;
    const alertSpy = jest.spyOn(window, 'alert').mockImplementation(() => undefined);

    mockGetStates.mockResolvedValue([{ stateid: 1, text: 'state.new' }]);
    (updateOrCreateResume as jest.Mock).mockReturnValueOnce(
      new Promise((done) => {
        resolve = done;
      })
    );
    renderContainer();
    const position = await screen.findByLabelText(i18n.t('resumeEdit.position'));

    fireEvent.change(position, { target: { value: 'Developer' } });
    await screen.findByRole('option', { name: i18n.t('state.new') });
    fireEvent.click(screen.getByRole('button', { name: i18n.t('common.save') }));
    await waitFor(() => expect(updateOrCreateResume).toHaveBeenCalledTimes(1));
    expect(position).toBeDisabled();
    expect(screen.getByLabelText(i18n.t('common.status'))).toBeDisabled();
    expect(screen.getByLabelText(i18n.t('resumeEdit.comment'))).toBeDisabled();
    expect(screen.getByRole('button', { name: i18n.t('resumeEdit.backToList') })).toBeDisabled();
    expect(screen.getByRole('status')).toHaveTextContent(i18n.t('common.saving'));
    expect(updateOrCreateResume).toHaveBeenCalledWith(
      expect.objectContaining({ position: 'Developer' })
    );
    await act(async () => resolve({ success: true, resumeId: 7, stateId: 0 }));
    expect(alertSpy).toHaveBeenCalled();
    alertSpy.mockRestore();
  });

  it('zeigt beim Wiederöffnen keinen veralteten Cache-Status während des Abrufs', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const stale = {
      resumeId: 7,
      ref: 0,
      position: 'Developer',
      stateId: 1,
      stateText: '',
      link: '',
      comment: '',
      created: '',
      company: null,
      recrutingCompany: null,
      contactCompany: null,
      contactRecrutingCompany: null,
    };
    let resolveRequest!: (value: typeof stale) => void;

    client.setQueryData(resumesKeys.byId(7, 0), stale);
    await client.invalidateQueries({ queryKey: resumesKeys.byId(7, 0) });
    mockGetStates.mockResolvedValue([
      { stateid: 1, text: 'state.new' },
      { stateid: 2, text: 'state.sent' },
    ]);
    (getResumeById as jest.Mock).mockReturnValueOnce(
      new Promise((resolve) => {
        resolveRequest = resolve;
      })
    );
    renderContainer(7, client);
    await waitFor(() => expect(getResumeById).toHaveBeenCalled());
    expect(screen.queryByDisplayValue('Developer')).not.toBeInTheDocument();
    resolveRequest({ ...stale, stateId: 2 });
    await screen.findByDisplayValue('Developer');
    await waitFor(() => expect(screen.getByLabelText(i18n.t('common.status'))).toHaveValue('2'));
  });
});
