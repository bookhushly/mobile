import {
  amenityWords,
  type Category,
  type Filters,
  type HotelAmenity,
} from '@/features/customer/domain/discover';
import { cardOf, type ListingCardModel } from '@/features/customer/domain/listingCard';
import {
  activeFilters,
  type ActiveFilter,
  type FilterKey,
} from '@/features/customer/domain/nearMatches';
import type { ApartmentItem, EventItem, HotelItem } from '@/features/customer/schemas/listings';

// Results' closest section (web PR 270). One request with the search's own filters plus
// `match=closest`: the server keeps the hard filters (category, state, the words typed) and ranks by
// how many of the rest each listing meets (`match_score`), naming the misses (`unmet`, query keys).
// The owner's rule stays: filters narrow the list but never empty it. Pure.

/**
 * What a closest listing misses: a filter, `someAmenities` when the server can't say which, or
 * `city` (soft in closest mode: the listing is elsewhere in the state).
 */
export type MissKey = FilterKey | 'someAmenities' | 'city';

type ItemFor = { hotels: HotelItem; serviced_apartments: ApartmentItem; events: EventItem };
type Scored = { unmet?: readonly string[] | null; amenities?: readonly string[] };

// Query key → the app's filter. Only keys the app sends; anything else (a key a later deploy adds)
// is skipped, never shown raw. `city` is the search's place, not a filter: handled on its own.
const UNMET: Record<Category, Readonly<Record<string, FilterKey | 'amenities'>>> = {
  hotels: {
    price_min: 'price',
    price_max: 'price',
    min_rating: 'minRating',
    breakfast_offered: 'breakfast',
    hotel_has_generator: 'generator24h',
    max_occupancy: 'guests',
    nihotour_only: 'certified',
    amenities: 'amenities',
  },
  serviced_apartments: {
    price_min: 'price',
    price_max: 'price',
    bedrooms: 'bedrooms',
    furnished: 'furnished',
    generator_available: 'generator',
  },
  events: { price_min: 'price', price_max: 'price', event_date: 'eventDate' },
};

const SOME_AMENITIES = 'Some amenities';
const SHOWN_MISSES = 2;

/** The same search, ranked instead of filtered. "This weekend" is filtered on the device, so it
 * would hide the closest too: it is left out. */
export function closestFilters(f: Filters): Filters {
  const out: Filters = { ...f, match: 'closest' };
  if (out.eventDate === 'weekend') delete out.eventDate;
  return out;
}

// `unmet` says only "amenities": name the asked-for ones the listing's own list lacks. When that
// can't be told, one asked → that one; several → "some amenities" (never claim all are missing).
function amenityMisses(f: Filters, item: Scored): MissKey[] {
  const asked: readonly HotelAmenity[] = f.amenities ?? [];
  const has = item.amenities ?? [];
  const lacking = asked.filter((a) => !has.includes(amenityWords(a)));
  if (item.amenities !== undefined && lacking.length > 0)
    return lacking.map((a): MissKey => `amenity:${a}`);
  const only = asked.length === 1 ? asked[0] : undefined;
  if (only !== undefined) return [`amenity:${only}`];
  return asked.length > 0 ? ['someAmenities'] : [];
}

/** The filters this listing misses, once each, in the order the filters are listed. */
export function missKeys(cat: Category, f: Filters, item: Scored): MissKey[] {
  const raw = new Set<MissKey>();
  for (const key of item.unmet ?? []) {
    if (key === 'city') {
      raw.add('city');
      continue;
    }
    const k = UNMET[cat][key];
    if (k === undefined) continue;
    if (k === 'amenities') for (const a of amenityMisses(f, item)) raw.add(a);
    else raw.add(k);
  }
  const order = activeFilters(cat, f).map((a) => a.key);
  const known: MissKey[] = order.filter((k) => raw.has(k));
  return [
    ...(raw.has('city') ? (['city'] as const) : []),
    ...known,
    ...(raw.has('someAmenities') ? (['someAmenities'] as const) : []),
  ];
}

/**
 * What the card says it misses, in parts: "Not in Ikeja", "Not on: Today", then
 * "Doesn’t have: Pool, Gym" (two labels, then "+N"). Null when nothing known is missed.
 */
export function missLine(
  cat: Category,
  f: Filters,
  misses: readonly MissKey[],
  city: string | null = null,
): string | null {
  const labels = new Map(activeFilters(cat, f).map((a) => [a.key, a.label]));
  const parts: string[] = [];
  if (misses.includes('city') && city !== null && city.trim() !== '')
    parts.push(`Not in ${city.trim()}`);
  const day = misses.includes('eventDate') ? labels.get('eventDate') : undefined;
  if (day !== undefined) parts.push(`Not on: ${day}`);
  const words = misses.flatMap((k) => {
    if (k === 'city' || k === 'eventDate') return [];
    if (k === 'someAmenities') return [SOME_AMENITIES];
    const w = labels.get(k);
    return w === undefined ? [] : [w];
  });
  if (words.length > 0) {
    const head = words.slice(0, SHOWN_MISSES).join(', ');
    const more = words.length - SHOWN_MISSES;
    parts.push(`Doesn’t have: ${head}${more > 0 ? ` +${String(more)}` : ''}`);
  }
  return parts.length === 0 ? null : parts.join(' · ');
}

export type ClosestCard = { card: ListingCardModel; misses: MissKey[] };

const scoreOf = (i: { match_score?: number | null }) =>
  typeof i.match_score === 'number' ? i.match_score : 0;

/**
 * The closest listings not already shown above, most filters met first (the server's order
 * otherwise), each with what it misses. A card that misses nothing known gets an empty line so
 * cards side by side line up.
 */
export function closestCards<C extends Category>(
  cat: C,
  items: readonly ItemFor[C][],
  f: Filters,
  exclude: ReadonlySet<string>,
  nowMs: number,
  max: number,
  /** The searched city, for "Not in {city}". */
  city: string | null = null,
): ClosestCard[] {
  return items
    .map((item, at) => ({ item, at }))
    .sort((a, b) => scoreOf(b.item) - scoreOf(a.item) || a.at - b.at)
    .flatMap(({ item }) => {
      const card = cardOf(cat, item, nowMs);
      if (exclude.has(`${card.kind}:${card.id}`)) return [];
      const misses = missKeys(cat, f, item);
      return [{ card: { ...card, miss: missLine(cat, f, misses, city) ?? '' }, misses }];
    })
    .slice(0, max);
}

const MAX_PILLS = 3;

/** "Remove …" pills: the filters missed most often across the closest listings, three at most. */
export function removalPills(
  cat: Category,
  f: Filters,
  missesPerItem: readonly (readonly MissKey[])[],
): ActiveFilter[] {
  const counts = new Map<MissKey, number>();
  for (const misses of missesPerItem)
    for (const k of misses) counts.set(k, (counts.get(k) ?? 0) + 1);
  return activeFilters(cat, f)
    .map((a, at) => ({ a, at, n: counts.get(a.key) ?? 0 }))
    .filter((x) => x.n > 0)
    .sort((x, y) => y.n - x.n || x.at - y.at)
    .slice(0, MAX_PILLS)
    .map((x) => x.a);
}

/** Where a search looks: the words typed and, optionally, a state or city. */
export type SearchWhere = { q: string; state?: string; city?: string };

/**
 * The closest search with the place dropped (the category, words and filters kept), for when
 * nothing at all is listed there: Results never dead-ends (owner's rule; coordinator ruling,
 * 2026-12-21). Null when the search had no place to drop.
 */
export function widenedWhere(where: SearchWhere): SearchWhere | null {
  return where.state === undefined && where.city === undefined ? null : { q: where.q };
}
