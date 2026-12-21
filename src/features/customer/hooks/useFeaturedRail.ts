import { useMemo } from 'react';

import type { Filters } from '@/features/customer/domain/discover';
import { featuredCards } from '@/features/customer/domain/featured';
import type { ListingCardModel } from '@/features/customer/domain/listingCard';
import type { ListingsWhere } from '@/features/customer/hooks/customerKeys';
import { useListingsRail } from '@/features/customer/hooks/useListings';

const FEATURED: Filters = { sort: 'newest', featured: true };
const ANYWHERE: ListingsWhere = { q: '' };

export type FeaturedRail = {
  /** Empty while loading, when nothing is featured, or when every read failed: the rail hides. */
  cards: ListingCardModel[];
  refetch: () => Promise<unknown>;
};

/**
 * Explore's Featured rail (web PR 263): events anywhere, hotels and apartments in the chosen
 * place (like the stay rails), merged in the admins' order. It never shows an error of its own:
 * the other rails already carry one, and a failed read just contributes nothing.
 */
export function useFeaturedRail(
  stays: ListingsWhere,
  staysEnabled: boolean,
  nowMs: number,
  max: number,
): FeaturedRail {
  const events = useListingsRail('events', ANYWHERE, FEATURED);
  const hotels = useListingsRail('hotels', stays, FEATURED, { enabled: staysEnabled });
  const apartments = useListingsRail('serviced_apartments', stays, FEATURED, {
    enabled: staysEnabled,
  });
  const settled = !events.loading && !hotels.loading && !apartments.loading;
  const cards = useMemo(
    () =>
      settled
        ? featuredCards(
            {
              events: events.items,
              hotels: staysEnabled ? hotels.items : [],
              apartments: staysEnabled ? apartments.items : [],
            },
            nowMs,
            max,
          )
        : [],
    [settled, events.items, hotels.items, apartments.items, staysEnabled, nowMs, max],
  );
  const { refetch: refetchEvents } = events;
  const { refetch: refetchHotels } = hotels;
  const { refetch: refetchApartments } = apartments;
  const refetch = () =>
    Promise.allSettled([
      refetchEvents(),
      staysEnabled ? refetchHotels() : Promise.resolve(),
      staysEnabled ? refetchApartments() : Promise.resolve(),
    ]);
  return { cards, refetch };
}
