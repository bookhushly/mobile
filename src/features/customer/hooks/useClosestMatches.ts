import { useMemo } from 'react';

import {
  closestCards,
  closestFilters,
  removalPills,
  widenedWhere,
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
  /** The cards come from the wider search: nothing at all was listed in the place. */
  elsewhere: boolean;
  loading: boolean;
  /** A request failed (or is paused offline): "try again", never "nothing close". */
  failed: boolean;
  retry: () => void;
};

/**
 * What's closest to a search that found nothing or little (web PR 270): one request with the same
 * search and filters plus `match=closest`. When that finds nothing at all and the search had a
 * place, one more without the place (owner's rule: Results never dead-ends; coordinator ruling,
 * 2026-12-21). Listings already shown above are never offered again.
 */
export function useClosestMatches(
  cat: Category,
  where: ListingsWhere,
  filters: Filters,
  exclude: ReadonlySet<string>,
  nowMs: number,
  max: number,
): ClosestMatches {
  const asked = closestFilters(filters);
  const here = useListingsRail(cat, where, asked);
  const wider = widenedWhere(where);
  const hereSettled = here.settled !== false && !here.loading;
  const widen = wider !== null && hereSettled && !here.failed && here.items.length === 0;
  const there = useListingsRail(cat, wider ?? where, asked, { enabled: widen });
  const q = widen ? there : here;
  const loading = q.loading || (widen && there.settled === false && !there.failed);

  const cards = useMemo(
    () => closestCards(cat, q.items, filters, exclude, nowMs, max, where.city ?? null),
    [cat, q.items, filters, exclude, nowMs, max, where.city],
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
    found: !loading && !q.failed && cards.length > 0,
    elsewhere: widen,
    loading,
    failed: q.failed,
    retry: () => void refetch(),
  };
}
