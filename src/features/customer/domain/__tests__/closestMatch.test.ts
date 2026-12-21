import {
  closestCards,
  closestFilters,
  missKeys,
  missLine,
  removalPills,
  widenedWhere,
} from '@/features/customer/domain/closestMatch';
import { buildListingParams, type Filters } from '@/features/customer/domain/discover';
import type { EventItem, HotelItem } from '@/features/customer/schemas/listings';

const NOW = Date.UTC(2026, 9, 13, 11, 0, 0);

const hotel = (id: string, p: Partial<HotelItem> = {}): HotelItem => ({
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
  ...p,
});
const event = (id: string, p: Partial<EventItem> = {}): EventItem => ({
  id,
  title: `Event ${id}`,
  location: null,
  price: 5000,
  media_urls: null,
  vendor_name: null,
  event_date: '2026-10-20T00:00:00',
  event_time: null,
  low_stock_threshold: null,
  ...p,
});

const HOTEL_F: Filters = {
  sort: 'newest',
  priceMax: 50000,
  breakfastIncluded: true,
  certified: true,
  amenities: ['waves', 'dumbbell', 'wifi'],
};

describe('closestFilters (web PR 270)', () => {
  it('the same filters plus match=closest', () => {
    const f = closestFilters({ sort: 'price_asc', priceMax: 50000 });
    expect(f).toEqual({ sort: 'price_asc', priceMax: 50000, match: 'closest' });
    expect(buildListingParams('hotels', { q: '', page: 0 }, f, '2026-10-13').params).toEqual({
      sort: 'price_asc',
      page: '0',
      price_max: '50000',
      match: 'closest',
    });
  });

  it('drops "This weekend" (filtered on the device, so it would hide the closest too)', () => {
    expect(closestFilters({ sort: 'newest', eventDate: 'weekend' })).toEqual({
      sort: 'newest',
      match: 'closest',
    });
    expect(closestFilters({ sort: 'newest', eventDate: 'today' }).eventDate).toBe('today');
  });
});

describe('missKeys', () => {
  it('maps unmet query keys to the filters a guest set, once each, in filter order', () => {
    expect(
      missKeys(
        'hotels',
        HOTEL_F,
        hotel('h1', { unmet: ['nihotour_only', 'price_max', 'breakfast_offered'] }),
      ),
    ).toEqual(['price', 'breakfast', 'certified']);
    expect(
      missKeys(
        'hotels',
        { sort: 'newest', priceMin: 1, priceMax: 9 },
        hotel('h1', { unmet: ['price_min', 'price_max'] }),
      ),
    ).toEqual(['price']);
  });

  it('skips keys it does not know (never shown raw)', () => {
    expect(missKeys('hotels', HOTEL_F, hotel('h1', { unmet: ['floor', 'something_new'] }))).toEqual(
      [],
    );
  });

  // Review round 1: `city` is soft in closest mode; the card says it isn't there.
  it('an unmet city leads, for every category', () => {
    expect(missKeys('hotels', HOTEL_F, hotel('h1', { unmet: ['city', 'nihotour_only'] }))).toEqual([
      'city',
      'certified',
    ]);
    expect(missKeys('events', { sort: 'newest' }, event('e1', { unmet: ['city'] }))).toEqual([
      'city',
    ]);
  });

  it('names the amenities the listing lacks when its amenities are readable', () => {
    expect(
      missKeys('hotels', HOTEL_F, hotel('h1', { unmet: ['amenities'], amenities: ['Wi-Fi'] })),
    ).toEqual(['amenity:waves', 'amenity:dumbbell']);
  });

  it('one amenity asked: that one; several and unreadable: "some amenities"', () => {
    const one: Filters = { sort: 'newest', amenities: ['waves'] };
    expect(missKeys('hotels', one, hotel('h1', { unmet: ['amenities'] }))).toEqual([
      'amenity:waves',
    ]);
    expect(missKeys('hotels', HOTEL_F, hotel('h1', { unmet: ['amenities'] }))).toEqual([
      'someAmenities',
    ]);
  });

  it('covers apartments and events', () => {
    expect(
      missKeys(
        'serviced_apartments',
        { sort: 'newest', bedrooms: 2, furnished: true, generator: true },
        {
          ...hotel('a1'),
          unmet: ['generator_available', 'bedrooms', 'furnished'],
        },
      ),
    ).toEqual(['bedrooms', 'furnished', 'generator']);
    expect(
      missKeys(
        'events',
        { sort: 'newest', eventDate: 'today' },
        event('e1', { unmet: ['event_date'] }),
      ),
    ).toEqual(['eventDate']);
  });

  it('nothing unmet, or no unmet sent: nothing', () => {
    expect(missKeys('hotels', HOTEL_F, hotel('h1', { unmet: [] }))).toEqual([]);
    expect(missKeys('hotels', HOTEL_F, hotel('h1'))).toEqual([]);
  });
});

describe('missLine', () => {
  it('"Doesn’t have: Pool, Gym", two labels then +N', () => {
    expect(missLine('hotels', HOTEL_F, ['amenity:waves', 'amenity:dumbbell'])).toBe(
      'Doesn’t have: Pool, Gym',
    );
    expect(missLine('hotels', HOTEL_F, ['price', 'breakfast', 'certified'])).toBe(
      'Doesn’t have: Under ₦50,000, Breakfast included +1',
    );
    expect(missLine('hotels', HOTEL_F, ['someAmenities'])).toBe('Doesn’t have: Some amenities');
    expect(missLine('hotels', HOTEL_F, [])).toBeNull();
  });

  it('"Not in {city}" and "Not on: {day}" read as their own parts', () => {
    expect(missLine('hotels', HOTEL_F, ['city'], 'Ikeja')).toBe('Not in Ikeja');
    expect(missLine('hotels', HOTEL_F, ['city', 'certified'], 'Ikeja')).toBe(
      'Not in Ikeja · Doesn’t have: NIHOTOUR certified',
    );
    const today: Filters = { sort: 'newest', eventDate: 'today', priceMax: 5000 };
    expect(missLine('events', today, ['eventDate'])).toBe('Not on: Today');
    expect(missLine('events', today, ['city', 'price', 'eventDate'], 'Ikeja')).toBe(
      'Not in Ikeja · Not on: Today · Doesn’t have: Under ₦5,000',
    );
    // No city name to say: that part is left out.
    expect(missLine('hotels', HOTEL_F, ['city'])).toBeNull();
  });
});

describe('closestCards', () => {
  it('orders by match_score, drops what is already shown, says what each misses', () => {
    const items = [
      hotel('h1', { match_score: 1, unmet: ['price_max', 'certified'] }),
      hotel('h2', { match_score: 3, unmet: [] }),
      hotel('h3', { match_score: 2, unmet: ['nihotour_only'] }),
      hotel('h4', { match_score: 2, unmet: ['breakfast_offered'] }),
    ];
    const cards = closestCards('hotels', items, HOTEL_F, new Set(['hotel:h2']), NOW, 10);
    expect(cards.map((c) => c.card.id)).toEqual(['h3', 'h4', 'h1']);
    expect(cards.map((c) => c.card.miss)).toEqual([
      'Doesn’t have: NIHOTOUR certified',
      'Doesn’t have: Breakfast included',
      'Doesn’t have: Under ₦50,000',
    ]);
    expect(cards[2]?.misses).toEqual(['price']);
  });

  it('the searched city reaches the card', () => {
    const cards = closestCards(
      'hotels',
      [hotel('h1', { unmet: ['city'] })],
      HOTEL_F,
      new Set(),
      NOW,
      10,
      'Ikeja',
    );
    expect(cards[0]?.card.miss).toBe('Not in Ikeja');
  });

  it('a card that misses nothing known still gets an (empty) line, so cards line up', () => {
    const cards = closestCards(
      'hotels',
      [hotel('h1', { unmet: ['something_new'] })],
      HOTEL_F,
      new Set(),
      NOW,
      10,
    );
    expect(cards[0]?.card.miss).toBe('');
  });

  it('is capped', () => {
    const items = Array.from({ length: 12 }, (_, i) => hotel(`h${String(i)}`));
    expect(closestCards('hotels', items, HOTEL_F, new Set(), NOW, 5)).toHaveLength(5);
  });
});

describe('removalPills', () => {
  it('the most common misses first, three at most, each a filter to remove', () => {
    const pills = removalPills('hotels', HOTEL_F, [
      ['certified', 'price'],
      ['certified'],
      ['breakfast', 'certified', 'amenity:waves'],
      ['breakfast'],
      ['someAmenities'],
    ]);
    expect(pills).toEqual([
      { key: 'certified', label: 'NIHOTOUR certified' },
      { key: 'breakfast', label: 'Breakfast included' },
      { key: 'price', label: 'Under ₦50,000' },
    ]);
  });

  it('ties keep the filter order; "some amenities" is never a pill', () => {
    expect(
      removalPills('hotels', HOTEL_F, [['amenity:waves', 'price'], ['someAmenities']]).map(
        (p) => p.key,
      ),
    ).toEqual(['price', 'amenity:waves']);
  });
});

// Coordinator ruling 2026-12-21: nothing at all in the place → one more closest search without it.
describe('widenedWhere', () => {
  it('drops the place, keeps the words', () => {
    expect(widenedWhere({ q: 'jazz', state: 'Lagos' })).toEqual({ q: 'jazz' });
    expect(widenedWhere({ q: '', state: 'Rivers', city: 'Port Harcourt' })).toEqual({ q: '' });
  });

  it('nothing to widen without a place', () => {
    expect(widenedWhere({ q: 'jazz' })).toBeNull();
  });
});
