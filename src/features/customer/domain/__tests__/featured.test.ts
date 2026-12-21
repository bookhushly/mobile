import { buildListingParams } from '@/features/customer/domain/discover';
import { featuredCards } from '@/features/customer/domain/featured';
import type { ApartmentItem, EventItem, HotelItem } from '@/features/customer/schemas/listings';

const NOW = Date.UTC(2026, 9, 13, 11, 0, 0);

const hotel = (id: string, rank: number | null): HotelItem => ({
  id,
  title: `Hotel ${id}`,
  location: null,
  price: 45000,
  media_urls: null,
  city: 'Ikeja',
  state: 'Lagos',
  avg_rating: null,
  review_count: null,
  breakfast_offered: null,
  generator_available: null,
  featured: rank !== null,
  featured_rank: rank,
});
const apartment = (id: string, rank: number | null): ApartmentItem => ({
  id,
  title: `Apartment ${id}`,
  location: null,
  price: 30000,
  media_urls: null,
  city: 'Lagos',
  state: 'Lagos',
  area: null,
  apartment_type: null,
  bedrooms: null,
  bathrooms: null,
  max_guests: null,
  minimum_stay: null,
  avg_rating: null,
  review_count: null,
  furnished: null,
  featured: rank !== null,
  featured_rank: rank,
});
const event = (id: string, rank: number | null): EventItem => ({
  id,
  title: `Event ${id}`,
  location: null,
  price: 5000,
  media_urls: null,
  vendor_name: null,
  event_date: '2026-10-20T00:00:00',
  event_time: null,
  low_stock_threshold: null,
  featured: rank !== null,
  featured_rank: rank,
});

describe('featuredCards (web PR 263)', () => {
  it('merges the three lists by featured_rank; ties go events, hotels, apartments', () => {
    const cards = featuredCards(
      {
        events: [event('e1', 2), event('e2', 5)],
        hotels: [hotel('h1', 1), hotel('h2', 2)],
        apartments: [apartment('a1', 2), apartment('a2', 0)],
      },
      NOW,
      10,
    );
    expect(cards.map((c) => c.id)).toEqual(['a2', 'h1', 'e1', 'h2', 'a1', 'e2']);
    expect(cards.map((c) => c.kind)).toEqual([
      'apartment',
      'hotel',
      'event',
      'hotel',
      'apartment',
      'event',
    ]);
  });

  it('keeps the server order within a category when ranks are missing, after the ranked ones', () => {
    const cards = featuredCards(
      {
        events: [{ ...event('e1', null), featured: true }, event('e2', 3)],
        hotels: [{ ...hotel('h1', null), featured: true }],
        apartments: [],
      },
      NOW,
      10,
    );
    expect(cards.map((c) => c.id)).toEqual(['e2', 'e1', 'h1']);
  });

  it('never shows a listing the server did not mark featured (a deploy that ignores the param)', () => {
    const notFeatured = { ...hotel('h9', null), featured: false };
    const unmarked: HotelItem = { ...hotel('h8', null) };
    delete unmarked.featured;
    expect(
      featuredCards({ events: [], hotels: [notFeatured, unmarked], apartments: [] }, NOW, 10),
    ).toEqual([]);
  });

  it('is capped', () => {
    const events = Array.from({ length: 8 }, (_, i) => event(`e${String(i)}`, i));
    expect(featuredCards({ events, hotels: [], apartments: [] }, NOW, 5)).toHaveLength(5);
  });
});

describe('buildListingParams featured', () => {
  it('sends featured=true only when asked', () => {
    const q = { q: '', page: 0 };
    expect(
      buildListingParams('hotels', q, { sort: 'newest', featured: true }, '2026-10-13').params
        .featured,
    ).toBe('true');
    expect(
      buildListingParams('hotels', q, { sort: 'newest' }, '2026-10-13').params.featured,
    ).toBeUndefined();
  });
});
