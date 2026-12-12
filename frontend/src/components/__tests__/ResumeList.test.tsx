// src/components/__tests__/ResumeList.test.tsx
// S-06: Ladefehler der Liste werden als ApiErrorAlert (i18n-Key, role=alert)
// angeboten – mit Retry, der den Abruf wiederholt.

import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

import ResumeList from '../ResumeList';
import i18n from 'utils/i18n/i18n';
import { ApiError } from '../../shared/api/apiRequest';
import {
  getHistoryByResumeId,
  getResumesWithUsers,
  getUserAnredeAndName,
  getStates,
} from '../../shared/api/queries';

jest.mock('../../shared/api/queries', () => ({
  __esModule: true,
  getResumesWithUsers: jest.fn(),
  getHistoryByResumeId: jest.fn().mockResolvedValue([]),
  getUserAnredeAndName: jest.fn(),
  getStates: jest.fn().mockResolvedValue([]),
  logout: jest.fn().mockResolvedValue(undefined),
}));

const mockGetResumes = getResumesWithUsers as jest.Mock;
const mockGetAnredeAndName = getUserAnredeAndName as jest.Mock;
const mockGetStates = getStates as jest.Mock;

const renderList = () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });

  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/resumes']}>
        <Routes>
          <Route path="/resumes" element={<ResumeList />} />
          <Route path="/resume/1" element={<h1>Bewerbung 1</h1>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );
};

describe('ResumeList (S-06 ApiErrorAlert)', () => {
  beforeAll(async () => {
    await i18n.changeLanguage('de');
  });

  beforeEach(() => {
    jest.clearAllMocks();
    // Nicht eingeloggt: /meanrede schlägt fehl -> kein Name im Titel.
    mockGetAnredeAndName.mockRejectedValue(new ApiError(401, 'backend.error.auth.unauthorized'));
    mockGetStates.mockResolvedValue([]);
  });

  it('zeigt bei Netzwerkfehlern den Key im Alert und der Retry lädt neu', async () => {
    mockGetResumes
      .mockRejectedValueOnce(new ApiError(0, 'api.error.network'))
      .mockResolvedValueOnce([]);

    renderList();

    const alert = await screen.findByRole('alert');

    expect(alert).toHaveTextContent(i18n.t('api.error.network'));

    fireEvent.click(screen.getByRole('button', { name: i18n.t('errorBoundary.retry') }));

    await waitFor(() => expect(mockGetResumes).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
  });

  it('zeigt bei Fehler ohne ApiError den globalen Server-Key', async () => {
    mockGetResumes.mockRejectedValueOnce(new Error('boom'));

    renderList();

    const alert = await screen.findByRole('alert');

    expect(alert).toHaveTextContent(i18n.t('api.error.server'));
  });

  it('zeigt die geladene Bewerbung und öffnet Historie und Editor per Tastatur', async () => {
    const user = userEvent.setup();

    mockGetResumes.mockResolvedValueOnce([
      {
        resumeId: 1,
        position: 'Entwickler',
        company: { name: 'ACME' },
        recrutingCompany: null,
        stateId: 1,
        stateText: 'backend.db.state.registered',
        created: '01.01.2026',
      },
    ]);

    renderList();

    expect(await screen.findByText('Entwickler')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    const history = screen.getByRole('button', { name: 'Historie' });

    expect(history.querySelector('svg[data-icon="table-columns"]')).toHaveAttribute(
      'aria-hidden',
      'true'
    );
    history.focus();
    await user.keyboard(' ');
    expect(await screen.findByRole('dialog', { name: 'Entwickler' })).toBeInTheDocument();
    expect(await screen.findByText('Kein Verlauf gefunden')).toBeInTheDocument();
    expect(getHistoryByResumeId).toHaveBeenCalledWith({ resumeId: 1, refId: 0 });
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    const view = screen.getByRole('button', { name: 'Anschauen/Ändern' });

    expect(view.querySelector('svg[data-icon="eye"]')).toHaveAttribute('aria-hidden', 'true');
    view.focus();
    await user.keyboard('{Enter}');
    expect(await screen.findByRole('heading', { name: 'Bewerbung 1' })).toBeInTheDocument();
  });

  it('uses the available width while keeping the responsive card grid', async () => {
    mockGetResumes.mockResolvedValueOnce([{ resumeId: 1, position: 'Entwickler', stateText: '' }]);
    const { container } = renderList();

    expect(await screen.findByText('Entwickler')).toBeInTheDocument();
    expect(container.firstElementChild).toHaveClass('w-full', 'py-6');
    expect(container.firstElementChild).not.toHaveClass('max-w-5xl', 'p-6', 'px-6');
    expect(container.querySelector('.grid')).toHaveClass('grid-cols-1', 'md:grid-cols-2', 'gap-4');
  });

  it('bleibt auch dann ruhig, wenn der Abruf nach dem Retry erneut scheitert', async () => {
    mockGetResumes
      .mockRejectedValueOnce(new ApiError(500, 'api.error.server'))
      .mockRejectedValueOnce(new ApiError(500, 'api.error.server'));

    renderList();

    const alert = await screen.findByRole('alert');

    expect(alert).toHaveTextContent(i18n.t('api.error.server'));

    fireEvent.click(screen.getByRole('button', { name: i18n.t('errorBoundary.retry') }));

    // Der Alert bleibt bestehen, aber der Retry wurde tatsächlich erneut versucht.
    await waitFor(() => expect(mockGetResumes).toHaveBeenCalledTimes(2));
    expect(await screen.findByRole('alert')).toHaveTextContent(i18n.t('api.error.server'));
  });
});
