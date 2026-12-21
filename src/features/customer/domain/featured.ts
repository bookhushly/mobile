import { cardOf, type ListingCardModel } from '@/features/customer/domain/listingCard';
import type { ApartmentItem, EventItem, HotelItem } from '@/features/customer/schemas/listings';

// Explore's "Featured" rail (web PR 263): `GET /api/listings?featured=true` per category, merged
// in the admins' `featured_rank` order (lower first). Pure.

export type FeaturedLists = {
  events: readonly EventItem[];
  hotels: readonly HotelItem[];
  apartments: readonly ApartmentItem[];
};

type Ranked = { card: ListingCardModel; rank: number; tie: number; at: number };

// Only what the server marked featured: a deploy that ignores `featured=true` sends the normal
// feed without the flag, and that must never read as curated.
const isFeatured = (i: { featured?: boolean | null }) => i.featured === true;
const rankOf = (r: number | null | undefined) =>
  typeof r === 'number' && Number.isFinite(r) ? r : Number.MAX_SAFE_INTEGER;

/** Featured cards, lowest rank first; ties go events, hotels, apartments, then server order. */
export function featuredCards(
  lists: FeaturedLists,
  nowMs: number,
  max: number,
): ListingCardModel[] {
  const ranked: Ranked[] = [
    ...lists.events.filter(isFeatured).map((i, at) => ({
      card: cardOf('events', i, nowMs),
      rank: rankOf(i.featured_rank),
      tie: 0,
      at,
    })),
    ...lists.hotels.filter(isFeatured).map((i, at) => ({
      card: cardOf('hotels', i, nowMs),
      rank: rankOf(i.featured_rank),
      tie: 1,
      at,
    })),
    ...lists.apartments.filter(isFeatured).map((i, at) => ({
      card: cardOf('serviced_apartments', i, nowMs),
      rank: rankOf(i.featured_rank),
      tie: 2,
      at,
    })),
  ];
  return ranked
    .sort((a, b) => a.rank - b.rank || a.tie - b.tie || a.at - b.at)
    .slice(0, max)
    .map((r) => r.card);
}
