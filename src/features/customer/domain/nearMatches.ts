import {
  amenityWords,
  type Category,
  type Filters,
  type HotelAmenity,
} from '@/features/customer/domain/discover';
import { formatNaira } from '@/shared/lib/formatNaira';

// The filters a guest set, in their words, and how to drop one (Results' "Remove …" pills). What's
// closest is ranked by the server now (web PR 270, `domain/closestMatch.ts`).

export type FilterKey =
  | 'price'
  | 'minRating'
  | 'breakfast'
  | 'generator24h'
  | 'guests'
  | 'certified'
  | `amenity:${HotelAmenity}`
  | 'bedrooms'
  | 'furnished'
  | 'generator'
  | 'eventDate';

export type ActiveFilter = { key: FilterKey; label: string };

// Whole naira through the central formatter (money rule).
const naira = (n: number) => formatNaira(Math.floor(n));
const real = (n: number | undefined): n is number =>
  n !== undefined && Number.isFinite(n) && n >= 1;

function priceLabel(f: Filters): string | null {
  const lo = real(f.priceMin) ? f.priceMin : null;
  const hi = real(f.priceMax) ? f.priceMax : null;
  if (lo !== null && hi !== null) return `${naira(lo)}–${naira(hi)}`;
  if (hi !== null) return `Under ${naira(hi)}`;
  if (lo !== null) return `${naira(lo)} and up`;
  return null;
}

function eventDateLabel(d: NonNullable<Filters['eventDate']>): string {
  if (d === 'today') return 'Today';
  if (d === 'weekend') return 'This weekend';
  return 'That date';
}

/** Each filter that narrows the list, in the words a guest reads (the sort is never one). */
export function activeFilters(cat: Category, f: Filters): ActiveFilter[] {
  const out: ActiveFilter[] = [];
  const price = priceLabel(f);
  if (price !== null) out.push({ key: 'price', label: price });
  switch (cat) {
    case 'hotels':
      if (f.minRating !== undefined)
        out.push({ key: 'minRating', label: `Rated ${String(f.minRating)}+` });
      if (f.breakfastIncluded === true) out.push({ key: 'breakfast', label: 'Breakfast included' });
      if (f.generator24h === true) out.push({ key: 'generator24h', label: 'Has a generator' });
      if (f.guests !== undefined && f.guests > 1)
        out.push({ key: 'guests', label: `${String(Math.floor(f.guests))} guests` });
      if (f.certified === true) out.push({ key: 'certified', label: 'NIHOTOUR certified' });
      for (const a of f.amenities ?? []) out.push({ key: `amenity:${a}`, label: amenityWords(a) });
      return out;
    case 'serviced_apartments':
      if (f.bedrooms !== undefined)
        out.push({
          key: 'bedrooms',
          label: f.bedrooms === 1 ? '1 bedroom' : `${String(f.bedrooms)} bedrooms`,
        });
      if (f.furnished === true) out.push({ key: 'furnished', label: 'Furnished' });
      if (f.generator === true) out.push({ key: 'generator', label: 'Has a generator' });
      return out;
    case 'events':
      if (f.eventDate !== undefined)
        out.push({ key: 'eventDate', label: eventDateLabel(f.eventDate) });
      return out;
  }
}

const isAmenityKey = (k: FilterKey): k is `amenity:${HotelAmenity}` => k.startsWith('amenity:');

/** The same filters without one of them. */
export function withoutFilter(f: Filters, key: FilterKey): Filters {
  const o: Filters = { ...f };
  if (isAmenityKey(key)) {
    const left = (f.amenities ?? []).filter((a) => `amenity:${a}` !== key);
    delete o.amenities;
    return left.length > 0 ? { ...o, amenities: left } : o;
  }
  switch (key) {
    case 'price':
      delete o.priceMin;
      delete o.priceMax;
      return o;
    case 'minRating':
      delete o.minRating;
      return o;
    case 'breakfast':
      delete o.breakfastIncluded;
      return o;
    case 'generator24h':
      delete o.generator24h;
      return o;
    case 'guests':
      delete o.guests;
      return o;
    case 'certified':
      delete o.certified;
      return o;
    case 'bedrooms':
      delete o.bedrooms;
      return o;
    case 'furnished':
      delete o.furnished;
      return o;
    case 'generator':
      delete o.generator;
      return o;
    case 'eventDate':
      delete o.eventDate;
      return o;
  }
}
