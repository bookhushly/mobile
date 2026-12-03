import { useQuery } from '@tanstack/react-query';
import { Platform } from 'react-native';

import { discoverKeys } from '@/features/customer/hooks/customerKeys';
import { geocodeAddress, type Point } from '@/shared/platform/geocode';

/**
 * The listing's address as a map point, once per address per session (the geocoder warns against
 * many requests at a time). iOS only for now; elsewhere, and on no match, no point.
 */
export function useGeocode(address: string | null): { point: Point | null; pending: boolean } {
  const enabled = Platform.OS === 'ios' && address !== null && address.trim() !== '';
  const q = useQuery({
    queryKey: discoverKeys.geocode(address ?? ''),
    queryFn: () => geocodeAddress(address ?? ''),
    enabled,
    staleTime: Infinity,
    gcTime: 60 * 60 * 1000,
    // One quiet retry; a failure isn't cached as an answer (only successes get staleTime).
    retry: 1,
  });
  if (!enabled) return { point: null, pending: false };
  return { point: q.data ?? null, pending: q.isPending && !q.isError };
}
