import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { addSkill, deleteSkill, listSkills } from '../../shared/api/queries';
import { ApiError } from '../../shared/api/apiRequest';
import { recheckSession, sessionGeneration } from '../../shared/auth/sessionChanges';

export function useSkills(identity: number) {
  const client = useQueryClient();
  const queryKey = ['skills', identity] as const;
  const guarded = async <T>(operation: () => Promise<T>): Promise<T> => {
    const generation = sessionGeneration();

    try {
      const result = await operation();

      if (generation !== sessionGeneration()) throw new Error('Stale session');

      return result;
    } catch (error) {
      if (error instanceof ApiError && error.messageKey === 'backend.error.auth.identityChanged') {
        recheckSession();
      }
      throw error;
    }
  };
  const query = useQuery({
    queryKey,
    queryFn: ({ signal }) => guarded(() => listSkills(identity, signal)),
    retry: false,
  });
  const mutation = useMutation({
    mutationFn: (operation: { name: string } | { id: number }) =>
      guarded(async () => {
        if ('name' in operation) await addSkill(identity, operation.name);
        else await deleteSkill(identity, operation.id);
      }),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey });
    },
  });

  return { query, mutation };
}
