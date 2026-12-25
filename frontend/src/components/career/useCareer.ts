import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CareerType, CareerValues, deleteCareer, listCareer, saveCareer } from './careerData';
import { useSessionIdentity } from '../../shared/auth/sessionIdentity';
import { recheckSession, sessionGeneration } from '../../shared/auth/sessionChanges';
import { ApiError } from '../../shared/api/apiRequest';

export function useCareer(type: CareerType) {
  const client = useQueryClient();
  const identity = useSessionIdentity();
  const [error, setError] = useState(false);
  const queryKey = ['career', identity, type] as const;
  const query = useQuery({
    queryKey,
    queryFn: async ({ signal }) => {
      if (identity === undefined) throw new Error('Unverified session');
      const generation = sessionGeneration();

      try {
        const result = await listCareer(type, identity, signal);

        if (generation !== sessionGeneration()) throw new Error('Stale session');

        return result;
      } catch (error) {
        if (error instanceof ApiError && error.status === 409) recheckSession();
        throw error;
      }
    },
    retry: false,
    enabled: identity !== undefined,
  });
  const mutation = useMutation({
    mutationFn: async (operation: { values: CareerValues; id?: number } | { deleteId: number }) => {
      if (identity === undefined) throw new Error('Unverified session');
      const generation = sessionGeneration();

      try {
        if ('deleteId' in operation) await deleteCareer(type, operation.deleteId, identity);
        else await saveCareer(type, operation.values, operation.id, identity);
        if (generation !== sessionGeneration()) throw new Error('Stale session');
      } catch (error) {
        if (error instanceof ApiError && error.status === 409) recheckSession();
        throw error;
      }
    },
    onSuccess: async () => {
      setError(false);
      await client.invalidateQueries({ queryKey });
    },
    onError: () => setError(true),
  });

  return { query, mutation, error, clearError: () => setError(false) };
}
