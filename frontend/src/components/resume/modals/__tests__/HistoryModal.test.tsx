// src/components/resume/modals/__tests__/HistoryModal.test.tsx
// H-25 (Sonar ts:S9383): Der async-Ladefetch im useEffect wird bewusst als
// "void" gekennzeichnet. fetchData() faengt ihre Fehler selbst ab - ein
// rejectender Abruf darf weder zu einem unhandled Promise noch zum Absturz
// der Modal-Ansicht fuehren.

import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import { HistoryModal } from '../HistoryModal';
import i18n from 'utils/i18n/i18n';
import { getHistoryByResumeId } from '../../../../shared/api/queries';

jest.mock('../../../../shared/api/queries', () => ({
  __esModule: true,
  getHistoryByResumeId: jest.fn(),
  changeResumeStatus: jest.fn().mockResolvedValue({ success: true }),
  getStates: jest.fn().mockResolvedValue([]),
}));

const mockGetHistory = getHistoryByResumeId as jest.Mock;

const renderModal = () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });

  return render(
    <QueryClientProvider client={client}>
      <HistoryModal
        isOpen
        onClose={jest.fn()}
        resumeId={1}
        refId={1}
        resumeTitle="Bewerbung"
        currentStateId={-1}
        onStatusChanged={jest.fn()}
      />
    </QueryClientProvider>
  );
};

describe('HistoryModal (H-25, ts:S9383)', () => {
  beforeAll(async () => {
    await i18n.changeLanguage('de');
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('zeigt einen Fehler statt eines falschen Leerzustands bei fehlgeschlagenem Abruf', async () => {
    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined);

    mockGetHistory.mockRejectedValue(new Error('network down'));

    renderModal();

    expect(await screen.findByText(i18n.t('api.error.history_fetch_failed'))).toBeInTheDocument();
    expect(screen.queryByText(i18n.t('resume.history.noHistory'))).not.toBeInTheDocument();
    await waitFor(() => expect(errorSpy).toHaveBeenCalled());
    expect(mockGetHistory).toHaveBeenCalledWith({ resumeId: 1, refId: 1 });

    errorSpy.mockRestore();
  });

  it('zeigt die History-Eintraege bei erfolgreichem Abruf', async () => {
    mockGetHistory.mockResolvedValue([{ status: 'state.new', date: '2026-01-01' }]);

    renderModal();

    expect(await screen.findByText(i18n.t('state.new'))).toBeInTheDocument();
    expect(mockGetHistory).toHaveBeenCalledWith({ resumeId: 1, refId: 1 });
  });
});
