import { useMemo } from 'react';

import {
  closestCards,
  closestFilters,
  removalPills,
  type ClosestCard,
} from '@/features/customer/domain/closestMatch';
import type { Category, Filters } from '@/features/customer/domain/discover';
import type { ActiveFilter } from '@/features/customer/domain/nearMatches';
import type { ListingsWhere } from '@/features/customer/hooks/customerKeys';
import { useListingsRail } from '@/features/customer/hooks/useListings';

export type ClosestMatches = {
  cards: readonly ClosestCard[];
  /** The filters missed most often, as "Remove …" pills (three at most). */
  pills: readonly ActiveFilter[];
  /** Something close turned up to show. */
  found: boolean;
  loading: boolean;
  /** The request failed (or is paused offline): "try again", never "nothing close". */
  failed: boolean;
  retry: () => void;
};

/**
 * What's closest to a search that found nothing or little (web PR 270): one request with the same
 * search and filters plus `match=closest`. Listings already shown above are never offered again.
 */
export function useClosestMatches(
  cat: Category,
  where: ListingsWhere,
  filters: Filters,
  exclude: ReadonlySet<string>,
  nowMs: number,
  max: number,
): ClosestMatches {
  const q = useListingsRail(cat, where, closestFilters(filters));
  const cards = useMemo(
    () => closestCards(cat, q.items, filters, exclude, nowMs, max),
    [cat, q.items, filters, exclude, nowMs, max],
  );
  const pills = useMemo(
    () =>
      removalPills(
        cat,
        filters,
        cards.map((c) => c.misses),
      ),
    [cat, filters, cards],
  );
  const { refetch } = q;
  return {
    cards,
    pills,
    found: !q.loading && !q.failed && cards.length > 0,
    loading: q.loading,
    failed: q.failed,
    retry: () => void refetch(),
  };
}
