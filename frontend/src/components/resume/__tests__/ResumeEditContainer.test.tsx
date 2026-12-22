// src/components/resume/__tests__/ResumeEditContainer.test.tsx
// S-05: ResumeEditContainer lädt die Status-Liste über den Wörterbuch-Cache
// useStates() statt eines direkten getStates()-Aufrufs (inkl. Fehlerpfad).

import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

import ResumeEditContainer from '../ResumeEditContainer';
import i18n from 'utils/i18n/i18n';
import { getResumeById, getStates } from '../../../shared/api/queries';
import { ApiError } from '../../../shared/api/apiRequest';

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
const mockGetResumeById = getResumeById as jest.Mock;

const renderContainer = (id = '0') => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });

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
});

describe('ResumeEditContainer read errors', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('de');
    mockGetStates.mockResolvedValue([]);
    mockGetResumeById.mockReset();
  });

  it('shows an accessible not-found error rather than a loader or form', async () => {
    mockGetResumeById.mockRejectedValue(new ApiError(404, 'backend.error.notFound.resumeNotFound'));
    renderContainer('7');

    expect(await screen.findByRole('alert')).toHaveTextContent(
      i18n.t('backend.error.notFound.resumeNotFound')
    );
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.queryByLabelText(i18n.t('resumeEdit.position'))).not.toBeInTheDocument();
  });

  it('shows the session-expired message for a 401', async () => {
    mockGetResumeById.mockRejectedValue(new ApiError(401, 'backend.error.auth.unauthorized'));
    renderContainer('7');

    expect(await screen.findByRole('alert')).toHaveTextContent(i18n.t('login.sessionExpired'));
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.queryByLabelText(i18n.t('resumeEdit.position'))).not.toBeInTheDocument();
  });

  it('renders the loaded resume normally', async () => {
    mockGetResumeById.mockResolvedValue({
      resumeId: 7,
      ref: 0,
      position: 'Developer',
      stateId: 0,
      stateText: '',
      link: '',
      comment: '',
      created: '2026-01-01',
      company: null,
      recrutingCompany: null,
      contactCompany: null,
      contactRecrutingCompany: null,
    });
    renderContainer('7');

    expect(await screen.findByLabelText(i18n.t('resumeEdit.position'))).toHaveValue('Developer');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
