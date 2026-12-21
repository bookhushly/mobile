import { useEffect, useMemo } from 'react';

import type { Filters } from '@/features/customer/domain/discover';
import { featuredCards } from '@/features/customer/domain/featured';
import type { ListingCardModel } from '@/features/customer/domain/listingCard';
import type { ListingsWhere } from '@/features/customer/hooks/customerKeys';
import { useListingsRail } from '@/features/customer/hooks/useListings';

const FEATURED: Filters = { sort: 'newest', featured: true };
const ANYWHERE: ListingsWhere = { q: '' };
// Whether the Featured rail had cards last time it settled (public data, not per user; in memory
// only, like the query cache it mirrors).
let shownLastTime = false;
/** Tests only: forget what the rail showed. */
export function forgetFeaturedShown(): void {
  shownLastTime = false;
}

export type FeaturedRail = {
  /** What has arrived so far, in rank order; empty when nothing is featured or every read failed. */
  cards: ListingCardModel[];
  /** Nothing has arrived yet, but the rail had cards last time: hold its place with a skeleton. */
  loading: boolean;
  refetch: () => Promise<unknown>;
};

/**
 * Explore's Featured rail (web PR 263): events anywhere, hotels and apartments in the chosen
 * place, merged in the admins' order as each answer arrives. A changed place keeps the last
 * answer until the new one is in. It never shows an error of its own: the other rails carry one.
 */
export function useFeaturedRail(
  stays: ListingsWhere,
  staysEnabled: boolean,
  nowMs: number,
  max: number,
): FeaturedRail {
  const keep = { keepPrevious: true };
  const events = useListingsRail('events', ANYWHERE, FEATURED, keep);
  const hotels = useListingsRail('hotels', stays, FEATURED, { ...keep, enabled: staysEnabled });
  const apartments = useListingsRail('serviced_apartments', stays, FEATURED, {
    ...keep,
    enabled: staysEnabled,
  });
  const cards = useMemo(
    () =>
      featuredCards(
        {
          events: events.items,
          hotels: staysEnabled ? hotels.items : [],
          apartments: staysEnabled ? apartments.items : [],
        },
        nowMs,
        max,
      ),
    [events.items, hotels.items, apartments.items, staysEnabled, nowMs, max],
  );
  const pending = events.loading || hotels.loading || apartments.loading;
  const shownBefore = shownLastTime;
  const hasCards = cards.length > 0;
  useEffect(() => {
    if (hasCards) shownLastTime = true;
    else if (!pending) shownLastTime = false;
  }, [hasCards, pending]);

  const { refetch: refetchEvents } = events;
  const { refetch: refetchHotels } = hotels;
  const { refetch: refetchApartments } = apartments;
  const refetch = () =>
    Promise.allSettled([
      refetchEvents(),
      staysEnabled ? refetchHotels() : Promise.resolve(),
      staysEnabled ? refetchApartments() : Promise.resolve(),
    ]);
  return { cards, loading: !hasCards && pending && shownBefore, refetch };
}
