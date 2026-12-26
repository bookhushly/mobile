import { useQuery } from '@tanstack/react-query';
import { useIsFocused } from 'expo-router';
import { useState } from 'react';

import { savedFactsDb } from '@/features/customer/api/savedFactsDb';
import type { SavedItem, SavedKind } from '@/features/customer/api/savedDb';
import type { FactsRead, SavedFacts } from '@/features/customer/domain/savedPage';
import { CustomerLoadError, discoverKeys } from '@/features/customer/hooks/customerKeys';
import { loadFailed } from '@/features/customer/hooks/loadState';
import { useFocusRefetch } from '@/features/customer/hooks/useFocusRefetch';
import type { ApiError } from '@/shared/lib/errors';
import type { Result } from '@/shared/lib/result';

const nothing = (): Promise<unknown> => Promise.resolve();

function useFacts<T>(
  kind: SavedKind,
  items: readonly SavedItem[],
  load: (ids: readonly string[]) => Promise<Result<FactsRead<T>, ApiError>>,
) {
  // Sorted, so the same set of hearts is the same read whatever order they were tapped in.
  const ids = items
    .filter((i) => i.kind === kind)
    .map((i) => i.listingId)
    .sort();
  const any = ids.length > 0;
  const q = useQuery({
    queryKey: discoverKeys.savedFacts(kind, ids),
    queryFn: async () => {
      const r = await load(ids);
      if (!r.ok) throw new CustomerLoadError(r.error);
      return r.value;
    },
    enabled: any,
  });
  // A heart changes the set: the last good answer stays while the new set is read, and if that
  // read fails. A listing it never asked about is unknown, not gone (`FactsRead.asked`).
  const [good, setGood] = useState<FactsRead<T> | undefined>(undefined);
  if (q.data !== undefined && q.data !== good) setGood(q.data);
  const data = q.data ?? good;
  const refetch = any ? q.refetch : nothing;
  useFocusRefetch(useIsFocused(), { isStale: q.isStale, refetch });
  return { data, pending: any && data === undefined && !loadFailed(q), refetch };
}

/**
 * Today's dates and prices of the saved listings. A read that fails leaves its kind `undefined`:
 * the page shows what was saved, without a price, and never calls a listing closed.
 */
export function useSavedFacts(items: readonly SavedItem[]): {
  facts: SavedFacts;
  /** The first read is still on its way. */
  pending: boolean;
  refetch: () => Promise<unknown>;
} {
  const event = useFacts('event', items, (ids) => savedFactsDb.events(ids));
  const hotel = useFacts('hotel', items, (ids) => savedFactsDb.hotels(ids));
  const apartment = useFacts('apartment', items, (ids) => savedFactsDb.apartments(ids));
  return {
    facts: { event: event.data, hotel: hotel.data, apartment: apartment.data },
    pending: event.pending || hotel.pending || apartment.pending,
    refetch: () => Promise.all([event.refetch(), hotel.refetch(), apartment.refetch()]),
  };
}
