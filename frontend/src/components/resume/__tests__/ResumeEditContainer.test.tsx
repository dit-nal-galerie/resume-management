// src/components/resume/__tests__/ResumeEditContainer.test.tsx
// S-05: ResumeEditContainer lädt die Status-Liste über den Wörterbuch-Cache
// useStates() statt eines direkten getStates()-Aufrufs (inkl. Fehlerpfad).

import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

import ResumeEditContainer from '../ResumeEditContainer';
import i18n from 'utils/i18n/i18n';
import { getStates } from '../../../shared/api/queries';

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

const renderContainer = () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });

  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/resume/0']}>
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
