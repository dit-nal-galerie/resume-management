// src/features/resumes/__tests__/hooks.test.tsx
// H-25 (Sonar ts:S3923): useChangeResumeStatus().onSuccess hatte zwei
// identische Bedingungszweige (ueberfluessige Bedingung entfernt). Das
// Verhalten bleibt: Nach einem erfolgreichen Statuswechsel werden ALLE
// Resume-Queries invalidiert - dieser Test sichert es.

import React from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import { useChangeResumeStatus } from '../hooks';
import { resumesKeys } from '../queryKeys';
import { changeResumeStatus } from '../../../shared/api/queries';

jest.mock('../../../shared/api/queries', () => ({
  __esModule: true,
  changeResumeStatus: jest.fn(),
  getResumesWithUsers: jest.fn(),
  getResumeById: jest.fn(),
  getHistoryByResumeId: jest.fn(),
  updateOrCreateResume: jest.fn(),
  getCompanies: jest.fn(),
  getContacts: jest.fn(),
}));

const mockChangeResumeStatus = changeResumeStatus as jest.Mock;

describe('useChangeResumeStatus (H-25, ts:S3923)', () => {
  it('invalidiert nach erfolgreichem Statuswechsel alle Resume-Queries', async () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    const invalidateSpy = jest.spyOn(client, 'invalidateQueries');

    mockChangeResumeStatus.mockResolvedValue({ success: true });

    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );

    const { result } = renderHook(() => useChangeResumeStatus(), { wrapper });

    await act(async () => {
      await result.current.mutateAsync({ resumeId: 1, stateId: 2, date: '2026-01-01' });
    });

    await waitFor(() => expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: resumesKeys.all }));
    expect(mockChangeResumeStatus).toHaveBeenCalledWith({
      resumeId: 1,
      stateId: 2,
      date: '2026-01-01',
    });
  });
});
