import { useQuery } from '@tanstack/react-query';

export const sessionIdentityKey = ['verifiedSessionIdentity'] as const;

/** Identity is populated only by the protected-route /me check. */
export function useSessionIdentity(): number | undefined {
  return useQuery<number>({
    queryKey: sessionIdentityKey,
    queryFn: () => Promise.reject(new Error('Identity must be verified')),
    enabled: false,
    staleTime: Infinity,
  }).data;
}
