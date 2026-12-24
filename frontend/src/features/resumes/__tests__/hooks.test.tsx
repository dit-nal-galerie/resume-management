// src/features/resumes/__tests__/hooks.test.tsx
// H-25 (Sonar ts:S3923): useChangeResumeStatus().onSuccess hatte zwei
// identische Bedingungszweige (ueberfluessige Bedingung entfernt). Das
// Verhalten bleibt: Nach einem erfolgreichen Statuswechsel werden ALLE
// Resume-Queries invalidiert - dieser Test sichert es.

import React from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import { useChangeResumeStatus, useResumeById, useUpsertResume } from '../hooks';
import { resumesKeys } from '../queryKeys';
import {
  changeResumeStatus,
  getResumeById,
  updateOrCreateResume,
} from '../../../shared/api/queries';
import { ApiError } from '../../../shared/api/apiRequest';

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
      await result.current.mutateAsync({
        resumeId: 1,
        stateId: 2,
        expectedStateId: 1,
        date: '2026-01-01',
      });
    });

    await waitFor(() => expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: resumesKeys.all }));
    expect(mockChangeResumeStatus).toHaveBeenCalledWith({
      resumeId: 1,
      stateId: 2,
      expectedStateId: 1,
      date: '2026-01-01',
    });
  });
});

describe.each([
  [
    'quick status',
    useChangeResumeStatus,
    changeResumeStatus,
    { resumeId: 1, stateId: 2, expectedStateId: 1, date: '2026-01-01' },
  ],
  [
    'form save',
    useUpsertResume,
    updateOrCreateResume,
    { resumeId: 1, stateId: 2, expectedStateId: 1 },
  ],
] as const)('%s cache freshness', (_name, useMutationHook, request, payload) => {
  it.each([true, false])('changes caches only on success: %s', async (success) => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    const list = resumesKeys.list();
    const detail = resumesKeys.byId(1, 0);
    const history = resumesKeys.history(1, 0);
    const otherRefDetail = resumesKeys.byId(1, 42);

    client.setQueryData(list, [{ resumeId: 1, stateId: 1 }]);
    client.setQueryData(detail, { resumeId: 1, stateId: 1 });
    client.setQueryData(otherRefDetail, { resumeId: 1, stateId: 1 });
    client.setQueryData(history, [{ status: 'old' }]);
    (request as jest.Mock).mockReset();
    if (success) {
      (request as jest.Mock).mockResolvedValue({ success: true });
    } else {
      (request as jest.Mock).mockRejectedValue(new Error('backend.error.conflict.statusChanged'));
    }
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    const { result } = renderHook(() => useMutationHook(), { wrapper });

    await act(async () => {
      await result.current.mutateAsync(payload as never).catch(() => undefined);
    });
    if (success) {
      expect(client.getQueryState(list)?.isInvalidated).toBe(true);
      expect(client.getQueryData(detail)).toBeUndefined();
      expect(client.getQueryData(otherRefDetail)).toBeUndefined();
      expect(client.getQueryData(history)).toBeUndefined();
    } else {
      expect(client.getQueryState(list)?.isInvalidated).toBe(false);
      expect(client.getQueryData(detail)).toEqual({ resumeId: 1, stateId: 1 });
      expect(client.getQueryData(history)).toEqual([{ status: 'old' }]);
    }
  });

  it('discards stale detail and history after a 409 and fetches fresh detail on reopening', async () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    const detail = resumesKeys.byId(1, 0);
    const history = resumesKeys.history(1, 0);
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );

    client.setQueryData(detail, { resumeId: 1, stateId: 1 });
    client.setQueryData(history, [{ status: 'old' }]);
    (request as jest.Mock).mockRejectedValueOnce(
      new ApiError(409, 'backend.error.conflict.statusChanged')
    );
    (getResumeById as jest.Mock).mockResolvedValueOnce({ resumeId: 1, stateId: 2 });
    const { result } = renderHook(() => useMutationHook(), { wrapper });

    await act(async () => {
      await result.current.mutateAsync(payload as never).catch(() => undefined);
    });
    expect(client.getQueryData(detail)).toBeUndefined();
    expect(client.getQueryData(history)).toBeUndefined();
    const reopened = renderHook(() => useResumeById(1, 0), { wrapper });

    await waitFor(() => expect(reopened.result.current.data).toEqual({ resumeId: 1, stateId: 2 }));
    expect(getResumeById).toHaveBeenCalledWith({ resumeId: 1, refId: 0 });
  });
});
