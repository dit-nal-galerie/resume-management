// src/features/resumes/hooks.ts
import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { resumesKeys } from './queryKeys';
import { ApiError } from '../../shared/api/apiRequest';
import {
  changeResumeStatus,
  getCompanies,
  getContacts,
  getHistoryByResumeId,
  getResumeById,
  getResumesWithUsers,
  updateOrCreateResume,
} from '../../shared/api/queries';

const TEN_MIN = 1000 * 60 * 10;

function refreshResumeCache(qc: QueryClient) {
  // An inactive detail must not be rendered from a stale baseline on reopening.
  qc.removeQueries({ queryKey: [...resumesKeys.all, 'byId'], type: 'inactive' });
  qc.removeQueries({ queryKey: [...resumesKeys.all, 'history'], type: 'inactive' });
  void qc.invalidateQueries({ queryKey: resumesKeys.all });
}

function refreshOnStaleConflict(qc: QueryClient, error: unknown) {
  if (
    error instanceof ApiError &&
    error.status === 409 &&
    error.messageKey === 'backend.error.conflict.statusChanged'
  ) {
    refreshResumeCache(qc);
  }
}

export function useResumesWithUsers() {
  return useQuery({
    queryKey: resumesKeys.list(),
    queryFn: getResumesWithUsers,
    staleTime: TEN_MIN,
  });
}

export function useResumeById(resumeId: number, refId: number, enabled = true) {
  return useQuery({
    queryKey: resumesKeys.byId(resumeId, refId),
    queryFn: () => getResumeById({ resumeId, refId }),
    enabled,
    staleTime: TEN_MIN,
  });
}

export function useUpsertResume() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: (payload: Parameters<typeof updateOrCreateResume>[0]) =>
      updateOrCreateResume(payload),
    onSuccess: () => refreshResumeCache(qc),
    onError: (error) => refreshOnStaleConflict(qc, error),
  });
}

export function useResumeHistory(resumeId: number, refId: number, enabled = true) {
  return useQuery({
    queryKey: resumesKeys.history(resumeId, refId),
    queryFn: () => getHistoryByResumeId({ resumeId, refId }),
    enabled,
    staleTime: TEN_MIN,
  });
}

export function useChangeResumeStatus() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: (payload: Parameters<typeof changeResumeStatus>[0]) => changeResumeStatus(payload),
    onSuccess: () => refreshResumeCache(qc),
    onError: (error) => refreshOnStaleConflict(qc, error),
  });
}

export function useCompanies(isRecruter: boolean = false) {
  return useQuery({
    queryKey: resumesKeys.companies(isRecruter),
    queryFn: () => getCompanies(isRecruter),
    staleTime: TEN_MIN,
  });
}

export function useContacts(refId: number, companyId: number, enabled = true) {
  return useQuery({
    queryKey: resumesKeys.contacts(refId, companyId),
    queryFn: () => getContacts({ refId, companyId }),
    enabled,
    staleTime: TEN_MIN,
  });
}
