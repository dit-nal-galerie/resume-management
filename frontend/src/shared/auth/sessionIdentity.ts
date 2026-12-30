import { useQuery } from '@tanstack/react-query';

export const sessionIdentityKey = ['verifiedSessionIdentity'] as const;
export const sessionSidKey = ['verifiedSessionSid'] as const;
export const verifiedSessionGenerationKey = ['verifiedSessionGeneration'] as const;

/** Identity is populated only by the protected-route /me check. */
export function useSessionIdentity(): number | undefined {
  return useQuery<number>({
    queryKey: sessionIdentityKey,
    queryFn: () => Promise.reject(new Error('Identity must be verified')),
    enabled: false,
    staleTime: Infinity,
  }).data;
}

/** Opaque session identifier, populated only after a successful /me check. */
export function useSessionSid(): string | undefined {
  return useQuery<string>({
    queryKey: sessionSidKey,
    queryFn: () => Promise.reject(new Error('Session must be verified')),
    enabled: false,
    staleTime: Infinity,
  }).data;
}

/** Generation captured by the most recent successful protected-route check. */
export function useVerifiedSessionGeneration(): number | undefined {
  return useQuery<number>({
    queryKey: verifiedSessionGenerationKey,
    queryFn: () => Promise.reject(new Error('Session must be verified')),
    enabled: false,
    staleTime: Infinity,
  }).data;
}
