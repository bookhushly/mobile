import { useQuery } from '@tanstack/react-query';

import { fetchHelp, fetchLegal } from '@/features/customer/api/contentApi';
import { contentKeys, CustomerLoadError } from '@/features/customer/hooks/customerKeys';
import { discoverRetry } from '@/features/customer/hooks/discoverRetry';
import { loadFailed } from '@/features/customer/hooks/loadState';
import type { HelpDoc, LegalDoc, LegalSlug } from '@/features/customer/schemas/content';
import type { ApiError } from '@/shared/lib/errors';
import { api } from '@/shared/api/instance';

// The server caches these for an hour, so asking sooner brings nothing new.
const FRESH_MS = 60 * 60 * 1000;

type Loaded<T> = {
  data: T | null;
  failed: boolean;
  /** Why, when it failed; null when offline paused it. */
  error: ApiError | null;
  fetching: boolean;
  refetch: () => Promise<unknown>;
};

/** Terms or Privacy, the website's own words. */
export function useLegal(slug: LegalSlug): Loaded<LegalDoc> {
  const q = useQuery({
    queryKey: contentKeys.doc(slug),
    queryFn: async ({ signal }) => {
      const r = await fetchLegal(api, slug, signal);
      if (!r.ok) throw new CustomerLoadError(r.error);
      return r.value;
    },
    staleTime: FRESH_MS,
    // Kept as long as it is fresh, or leaving the page for five minutes would drop it.
    gcTime: FRESH_MS,
    retry: discoverRetry,
  });
  return {
    data: q.data ?? null,
    failed: loadFailed(q),
    error: q.error instanceof CustomerLoadError ? q.error.apiError : null,
    fetching: q.isFetching,
    refetch: q.refetch,
  };
}

/** The Help centre's topics and questions. */
export function useHelp(): Loaded<HelpDoc> {
  const q = useQuery({
    queryKey: contentKeys.doc('help'),
    queryFn: async ({ signal }) => {
      const r = await fetchHelp(api, signal);
      if (!r.ok) throw new CustomerLoadError(r.error);
      return r.value;
    },
    staleTime: FRESH_MS,
    // Kept as long as it is fresh, or leaving the page for five minutes would drop it.
    gcTime: FRESH_MS,
    retry: discoverRetry,
  });
  return {
    data: q.data ?? null,
    failed: loadFailed(q),
    error: q.error instanceof CustomerLoadError ? q.error.apiError : null,
    fetching: q.isFetching,
    refetch: q.refetch,
  };
}
