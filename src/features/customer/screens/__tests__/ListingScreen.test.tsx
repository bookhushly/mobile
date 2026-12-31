import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { openBrowserAsync } from 'expo-web-browser';
import { Linking, Platform, ScrollView, Share } from 'react-native';

import type { ApartmentListing, HotelListing } from '@/features/customer/api/listingDetailDb';
import { useListing } from '@/features/customer/hooks/useListing';
import { useReviews } from '@/features/customer/hooks/useReviews';
import { useSaved, type Saved } from '@/features/customer/hooks/useSaved';
import { WEB_NOTE_KEY } from '@/features/customer/hooks/useWebNote';
import { WEB_NOTE } from '@/features/customer/ui/ListingFooter';
import {
  apartmentDetail,
  eventDetail,
  hotelDetail,
  roomRate,
  roomType,
  type EventDetail,
} from '@/features/customer/schemas/listings';
import { ListingScreen } from '@/features/customer/screens/ListingScreen';
import { plainKv } from '@/shared/platform/storage';

// Factories, not automocks: an automock loads the real module (supabase → native storage).
const mockIsTest = { value: false };
jest.mock('@/features/customer/hooks/useListing', () => ({
  useListing: jest.fn(),
  useIsTestListing: () => mockIsTest.value,
}));
jest.mock('@/features/customer/hooks/useSaved', () => ({ useSaved: jest.fn() }));
const mockProfile: { name: string | null } = { name: 'Ada Okafor' };
jest.mock('@/features/customer/hooks/useProfile', () => ({
  useProfile: () => ({ profile: mockProfile }),
}));
jest.mock('@/features/customer/hooks/useReviews', () => ({ useReviews: jest.fn() }));
// The map is iOS-only and geocodes on the device; these tests take the address-row fallback.
jest.mock('@/features/customer/hooks/useGeocode', () => ({
  useGeocode: () => ({ point: null, pending: false }),
}));
jest.mock('expo-router', () => ({ useIsFocused: () => true }));
// Off unless a test turns one on: the 4b hand-off tests run with every switch off.
const mockSwitches = { stays: false, events: false, payments: false };
jest.mock('@/shared/config/features', () => ({
  get CHECKOUT_STAYS_ENABLED() {
    return mockSwitches.stays;
  },
  get CHECKOUT_EVENTS_ENABLED() {
    return mockSwitches.events;
  },
  get CHECKOUT_PAYMENTS_ENABLED() {
    return mockSwitches.payments;
  },
}));
jest.mock('@/shared/api/instance', () => ({ clock: { serverNow: () => mockNow } }));
jest.mock('expo-web-browser', () => ({
  openBrowserAsync: jest.fn(() => Promise.resolve({ type: 'opened' })),
}));
jest.mock('@/shared/platform/storage', () => {
  const m = new Map<string, string>();
  return {
    plainKv: {
      get: jest.fn((k: string) => Promise.resolve(m.get(k) ?? null)),
      set: jest.fn((k: string, v: string) => {
        m.set(k, v);
        return Promise.resolve();
      }),
      delete: jest.fn((k: string) => {
        m.delete(k);
        return Promise.resolve();
      }),
    },
  };
});
const mockNow = Date.parse('2026-10-13T11:00:00Z'); // Tue 13 Oct, 12:00 Lagos

const mockListing = jest.mocked(useListing);
const mockSaved = jest.mocked(useSaved);
const mockReviews = jest.mocked(useReviews);
const ID = '0b6f1f4e-2c1a-4f6e-9a39-6f0e7d2b9c11';
const PHONE = '08031234567';
const HOTEL_URL = `https://bookhushly.com/services/hotels/${ID}`;

// Raw rows as the database sends them, private fields included: the schemas must drop them.
const PRIVATE = {
  vendor_phone: PHONE,
  whatsapp_number: PHONE,
  caretaker_phone: PHONE,
  agent_phone: PHONE,
};
const HOTEL: HotelListing = {
  hotel: hotelDetail.parse({
    ...PRIVATE,
    id: ID,
    name: 'Harbour Suites',
    description: '<p>Pool &amp; <b>gym</b>.</p><script>alert(1)</script>',
    address: '12 Marina Rd',
    city: 'Ikeja',
    state: 'Lagos',
    image_urls: ['https://cdn.test/1.jpg', 'http://cdn.test/2.jpg', 'https://cdn.test/3.jpg'],
    amenities: ['Pool', 'Gym', 'Wifi', 'Spa', 'Bar', 'Lounge', 'Parking'],
    check_in_time: '14:00',
    check_out_time: '12:00',
    breakfast_offered: 'included',
    avg_rating: 4.6,
    review_count: 5,
    min_room_price: 55000,
  }),
  roomTypes: [
    roomType.parse({
      id: 'rt1',
      hotel_id: ID,
      name: 'Deluxe king',
      max_occupancy: 2,
      base_price: 60000,
      size_sqm: 28,
    }),
  ],
  rates: [
    roomRate.parse({
      id: 'r1',
      room_type_id: 'rt1',
      beds: { king: 1, queen: 0, double: 0, single: 0 },
      price_per_night: 55000,
      is_default: true,
    }),
  ],
};
const APARTMENT: ApartmentListing = {
  apartment: apartmentDetail.parse({
    ...PRIVATE,
    id: ID,
    name: 'Lekki Loft',
    area: 'Lekki',
    city: 'Lagos',
    bedrooms: 2,
    price_per_night: 80000,
    price_per_week: 500000,
    minimum_stay: 2,
    caution_deposit: 50000,
    house_rules: 'No parties &amp; no smoking',
    status: 'active',
    avg_rating: null,
    review_count: 0,
  }),
  rules: [
    {
      id: 'p1',
      label: 'Christmas',
      start_date: '2026-12-20',
      end_date: '2027-01-02',
      price_per_night: 90000,
    },
  ],
};
const PKG = { name: 'Regular', price: 10000, remaining: 40, total: 200 };
function event(over: Record<string, unknown> = {}): EventDetail {
  return eventDetail.parse({
    ...PRIVATE,
    id: ID,
    title: 'Afrobeats night',
    description: 'Live band',
    location: 'Eko Hotel, Lagos',
    vendor_name: 'Eko Live',
    active: true,
    availability: 'available',
    event_date: '2026-10-17T00:00:00',
    event_time: '2026-10-17T18:00:00+00:00',
    ticket_packages: [
      { ...PKG, early_bird_price: 7000, early_bird_end: '2026-10-16T22:59:00Z' },
      { name: 'VIP', price: 25000, remaining: 10, total: 50 },
    ],
    ...over,
  });
}

const SAVED: Saved = {
  items: [],
  ready: true,
  loading: false,
  error: false,
  refetch: jest.fn(() => Promise.resolve()),
  isSaved: () => false,
  toggle: jest.fn(() => Promise.resolve('ok' as const)),
  lastRemoved: null,
  undo: jest.fn(() => Promise.resolve(null)),
  dismissUndo: jest.fn(),
  writeError: null,
  clearWriteError: jest.fn(),
};
const REVIEWS: ReturnType<typeof useReviews> = {
  error: null,
  reviews: [
    {
      id: 'rv1',
      customerName: 'Ada',
      rating: 5,
      // Cleaned when parsed (P6): the hook hands over plain text.
      comment: 'Lovely stay',
      verified: true,
      createdAt: '2026-10-01T10:00:00Z',
      vendorResponse: null,
      vendorResponseDate: null,
    },
  ],
  total: 5,
  loading: false,
  failed: false,
  retryAfterSec: null,
  hasMore: true,
  loadingMore: false,
  loadMore: jest.fn(),
  refetch: jest.fn(() => Promise.resolve()),
};

function show(
  data: HotelListing | ApartmentListing | EventDetail | null | undefined,
  error = false,
) {
  mockListing.mockReturnValue({
    data,
    error,
    apiError: null,
    refetch: jest.fn(() => Promise.resolve(undefined)),
  });
}
const HOTEL_SAVED = {
  listingId: ID,
  kind: 'hotel' as const,
  title: 'Harbour Suites',
  image: null,
  location: null,
};
const props = {
  id: ID,
  userId: 'u1',
  onCheckout: jest.fn(),
  onBack: jest.fn(),
  onSignInAgain: jest.fn(),
};
const allText = () => JSON.stringify(screen.toJSON());

beforeEach(async () => {
  jest.clearAllMocks();
  Object.assign(mockSwitches, { stays: false, events: false, payments: false });
  mockSaved.mockReturnValue(SAVED);
  mockReviews.mockReturnValue(REVIEWS);
  await plainKv.delete(WEB_NOTE_KEY);
});

afterEach(() => {
  jest.restoreAllMocks();
});

/** How each picture inside a poster is fitted to its box. */
function posterFits(poster: {
  queryAll: (
    f: (n: { props: Record<string, unknown> }) => boolean,
  ) => { props: Record<string, unknown> }[];
}) {
  return poster.queryAll((n) => n.props.contentFit !== undefined).map((n) => n.props.contentFit);
}

describe('hotel', () => {
  // "From" is hotels_with_pricing.min_room_price, the figure the cards, rails and results show:
  // the lowest price over rooms that can be booked, never a sold-out room type's.
  it('says from the lowest bookable price, as the cards do, not the cheapest room type', async () => {
    show({ ...HOTEL, hotel: { ...HOTEL.hotel, min_room_price: 85000 } });
    await render(<ListingScreen kind="hotel" {...props} />);
    expect(
      within(screen.getByTestId('listing-footer')).getByLabelText('From 85,000 naira per night'),
    ).toBeTruthy();
  });

  // The "Lowest price" tag agrees with "From": it marks the room priced at the lowest bookable
  // price, and only when no cheaper room type shows above it. A cheaper type the hotel can't sell
  // (the Lagoon House's sold-out twin) leaves the tag off: on the bookable king it would read as a
  // wrong label beside a cheaper card, and customers can't see which room types have rooms left.
  it('tags the cheapest room when it is the lowest bookable price', async () => {
    show({
      ...HOTEL,
      hotel: { ...HOTEL.hotel, min_room_price: 85000 },
      roomTypes: [
        roomType.parse({ id: 'king', hotel_id: ID, name: 'Deluxe king', base_price: 85000 }),
        roomType.parse({ id: 'suite', hotel_id: ID, name: 'Suite', base_price: 150000 }),
      ],
      rates: [],
    });
    await render(<ListingScreen kind="hotel" {...props} />);
    expect(screen.getByTestId('room-lowest-king')).toBeTruthy();
    expect(screen.queryByTestId('room-lowest-suite')).toBeNull();
  });

  it('tags no room when a cheaper room type that cannot be booked is shown', async () => {
    show({
      ...HOTEL,
      hotel: { ...HOTEL.hotel, min_room_price: 85000 },
      roomTypes: [
        roomType.parse({ id: 'twin', hotel_id: ID, name: 'Standard twin', base_price: 70000 }),
        roomType.parse({ id: 'king', hotel_id: ID, name: 'Deluxe king', base_price: 85000 }),
      ],
      rates: [],
    });
    await render(<ListingScreen kind="hotel" {...props} />);
    expect(screen.queryByTestId('room-lowest-king')).toBeNull();
    expect(screen.queryByTestId('room-lowest-twin')).toBeNull();
  });

  it('tags no room when nothing can be booked', async () => {
    show({
      ...HOTEL,
      hotel: { ...HOTEL.hotel, min_room_price: null },
      roomTypes: [
        roomType.parse({ id: 'twin', hotel_id: ID, name: 'Standard twin', base_price: 70000 }),
        roomType.parse({ id: 'king', hotel_id: ID, name: 'Deluxe king', base_price: 85000 }),
      ],
      rates: [],
    });
    await render(<ListingScreen kind="hotel" {...props} />);
    expect(screen.queryByTestId('room-lowest-twin')).toBeNull();
    expect(screen.queryByTestId('room-lowest-king')).toBeNull();
  });

  it('with no bookable room, says to see the rooms, as the cards do', async () => {
    show({ ...HOTEL, hotel: { ...HOTEL.hotel, min_room_price: null } });
    await render(<ListingScreen kind="hotel" {...props} />);
    expect(
      within(screen.getByTestId('listing-footer')).getByText('See rooms for prices'),
    ).toBeTruthy();
  });

  it('shows rooms, the from-price, plain-text description and the first reviews', async () => {
    show(HOTEL);
    await render(<ListingScreen kind="hotel" {...props} />);
    expect(screen.getByTestId('listing-title')).toHaveTextContent('Harbour Suites');
    expect(within(screen.getByTestId('room-rt1')).getByText('Deluxe king')).toBeTruthy();
    // Each fact on its own icon line; the card reads them as one.
    expect(screen.getByText('Up to 2 guests')).toBeTruthy();
    expect(screen.getByText('1 king bed')).toBeTruthy();
    expect(screen.getByText('28 m²')).toBeTruthy();
    expect(
      within(screen.getByTestId('listing-footer')).getByLabelText('From 55,000 naira per night'),
    ).toBeTruthy();
    expect(screen.getByTestId('description')).toHaveTextContent('Pool & gym.');
    expect(allText()).not.toMatch(/<p>|<b>|<script|alert\(/);
    expect(screen.getByText('Breakfast included')).toBeTruthy();
    expect(screen.getByText('Check-in from 2:00 pm')).toBeTruthy();
    expect(mockReviews).toHaveBeenCalledWith('hotel', ID, 10, { enabled: true });
    expect(screen.getByText('Lovely stay')).toBeTruthy();
    expect(screen.getByText('See all 5 reviews')).toBeTruthy();
    expect(screen.getByText('All amenities (7)')).toBeTruthy();
    expect(allText()).not.toContain(PHONE);
  });

  it('notes the web sign-in on the first hand-off only, above the footer (U1)', async () => {
    show(HOTEL);
    await render(<ListingScreen kind="hotel" {...props} />);
    expect(screen.queryByText(WEB_NOTE)).toBeNull();
    await fireEvent.press(screen.getByText('Book on bookhushly.com'));
    // The first tap shows the note instead of leaving the app.
    expect(openBrowserAsync).not.toHaveBeenCalled();
    const notice = screen.getByTestId('footer-notice');
    expect(within(notice).getByText(WEB_NOTE)).toBeTruthy();
    expect(within(screen.getByTestId('listing-footer')).queryByText(WEB_NOTE)).toBeNull();
    await fireEvent.press(within(notice).getByText('Continue'));
    expect(openBrowserAsync).toHaveBeenCalledWith(`https://bookhushly.com/services/hotels/${ID}`);
    expect(screen.queryByText(WEB_NOTE)).toBeNull();
    expect(await plainKv.get(WEB_NOTE_KEY)).toBe('1');
    // Once seen, the button opens the page at once.
    await fireEvent.press(screen.getByText('Book on bookhushly.com'));
    expect(openBrowserAsync).toHaveBeenCalledTimes(2);
  });

  it('the sign-in note can be dismissed without leaving the app', async () => {
    show(HOTEL);
    await render(<ListingScreen kind="hotel" {...props} />);
    await fireEvent.press(screen.getByText('Book on bookhushly.com'));
    await fireEvent.press(screen.getByRole('button', { name: 'Dismiss' }));
    expect(screen.queryByText(WEB_NOTE)).toBeNull();
    expect(openBrowserAsync).not.toHaveBeenCalled();
    expect(await plainKv.get(WEB_NOTE_KEY)).toBe('1');
  });

  it('the sign-in note takes precedence over Undo; the page opens only after Continue (L1)', async () => {
    mockSaved.mockReturnValue({ ...SAVED, lastRemoved: { ...HOTEL_SAVED } });
    show(HOTEL);
    await render(<ListingScreen kind="hotel" {...props} />);
    expect(screen.getByTestId('saved-undo')).toBeTruthy();
    await fireEvent.press(screen.getByText('Book on bookhushly.com'));
    const notice = screen.getByTestId('footer-notice');
    expect(within(notice).getByText(WEB_NOTE)).toBeTruthy();
    expect(screen.queryByTestId('saved-undo')).toBeNull();
    expect(openBrowserAsync).not.toHaveBeenCalled();
    await fireEvent.press(within(notice).getByText('Continue'));
    expect(openBrowserAsync).toHaveBeenCalledTimes(1);
    // The note closed: Undo is back.
    expect(screen.getByTestId('saved-undo')).toBeTruthy();
  });

  it('a failed Load more in the reviews sheet says so, with Try again', async () => {
    const loadMore = jest.fn();
    mockReviews.mockReturnValue({
      ...REVIEWS,
      hasMore: true,
      error: { kind: 'network' },
      loadMore,
    });
    show(HOTEL);
    await render(<ListingScreen kind="hotel" {...props} />);
    await fireEvent.press(screen.getByText('See all 5 reviews'));
    const sheet = within(screen.getByTestId('all-reviews'));
    expect(sheet.getByText('Couldn’t load more reviews — check your connection.')).toBeTruthy();
    expect(sheet.queryByRole('button', { name: 'Load more reviews' })).toBeNull();
    await fireEvent.press(sheet.getByRole('link', { name: 'Try again' }));
    expect(loadMore).toHaveBeenCalled();
  });

  it('the Undo banner floats above the footer, not inside it', async () => {
    mockSaved.mockReturnValue({ ...SAVED, lastRemoved: { ...HOTEL_SAVED } });
    show(HOTEL);
    await render(<ListingScreen kind="hotel" {...props} />);
    expect(within(screen.getByTestId('footer-notice')).getByTestId('saved-undo')).toBeTruthy();
    expect(within(screen.getByTestId('listing-footer')).queryByTestId('saved-undo')).toBeNull();
  });

  it.each([
    ['ios', { title: 'Harbour Suites', message: 'Harbour Suites', url: HOTEL_URL }],
    ['android', { title: 'Harbour Suites', message: `Harbour Suites\n${HOTEL_URL}` }],
  ])('shares the title with the web link once on %s', async (os, payload) => {
    jest.replaceProperty(Platform, 'OS', os as typeof Platform.OS);
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' });
    show(HOTEL);
    await render(<ListingScreen kind="hotel" {...props} />);
    await fireEvent.press(screen.getByTestId('listing-share'));
    expect(share).toHaveBeenCalledWith(payload);
    share.mockRestore();
  });

  it('starts the reviews with the detail, not after it (P5)', async () => {
    show(undefined);
    await render(<ListingScreen kind="hotel" {...props} />);
    expect(mockReviews).toHaveBeenCalledWith('hotel', ID, 10, { enabled: true });
  });

  it('See all opens a virtualised sheet on the same query, no second fetch (P5)', async () => {
    show(HOTEL);
    await render(<ListingScreen kind="hotel" {...props} />);
    await fireEvent.press(screen.getByText('See all 5 reviews'));
    expect(screen.getByTestId('all-reviews-list')).toBeTruthy();
    expect(within(screen.getByTestId('all-reviews')).getByText('Lovely stay')).toBeTruthy();
    // Every call is the one shared query.
    for (const call of mockReviews.mock.calls)
      expect(call).toEqual(['hotel', ID, 10, { enabled: true }]);
  });

  it('leads with the name, the place (opens Maps), the score and highlight chips (pick A)', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    show(HOTEL);
    await render(<ListingScreen kind="hotel" {...props} />);
    // No bare "Hotel" over a hotel's name: the page already says what it is.
    expect(screen.queryByTestId('listing-kind')).toBeNull();
    expect(within(screen.getByTestId('listing-place')).getByText('Ikeja, Lagos')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Rated 4.6 out of 5, 5 reviews' })).toBeTruthy();
    expect(
      within(screen.getByTestId('listing-highlights')).getByText('Breakfast included'),
    ).toBeTruthy();
    await fireEvent.press(screen.getByTestId('listing-place'));
    expect(open).toHaveBeenCalledWith(expect.stringContaining('12%20Marina%20Rd'));
  });

  it('reads the description right after the overview, before the rooms (U3)', async () => {
    show(HOTEL);
    await render(<ListingScreen kind="hotel" {...props} />);
    const text = allText();
    expect(text.indexOf('"About"')).toBeGreaterThan(-1);
    expect(text.indexOf('"About"')).toBeLessThan(text.indexOf('"Amenities"'));
    expect(text.indexOf('"About"')).toBeLessThan(text.indexOf('"Rooms"'));
  });

  it('saves with a snapshot from the heart', async () => {
    show(HOTEL);
    await render(<ListingScreen kind="hotel" {...props} />);
    await fireEvent.press(screen.getByTestId('listing-heart'));
    expect(SAVED.toggle).toHaveBeenCalledWith({
      listingId: ID,
      kind: 'hotel',
      title: 'Harbour Suites',
      image: 'https://cdn.test/1.jpg',
      location: 'Ikeja, Lagos',
    });
  });

  it('pages https photos with a "1 / 2" counter (Airbnb), and opens the viewer', async () => {
    show(HOTEL);
    await render(<ListingScreen kind="hotel" {...props} />);
    await fireEvent(screen.getByTestId('gallery'), 'layout', {
      nativeEvent: { layout: { width: 320, height: 200 } },
    });
    // The count is hidden from screen readers (each photo says "Photo 1 of 2").
    expect(
      screen.getByTestId('gallery-counter', { includeHiddenElements: true }),
    ).toHaveTextContent('1 / 2');
    // The next photo peeks at the edge (owner, 2026-12-03), so it mounts with the first (P4: two,
    // not all).
    expect(screen.getByTestId('gallery-photo-0')).toBeTruthy();
    expect(screen.getByTestId('gallery-photo-1')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Photo 1 of 2, Harbour Suites'));
    expect(screen.getByTestId('viewer-counter')).toHaveTextContent('1/2');
  });
});

describe('apartment', () => {
  it('says "No reviews yet" in the overview and shows no highlight chips', async () => {
    show(APARTMENT);
    await render(<ListingScreen kind="apartment" {...props} />);
    expect(screen.getByTestId('listing-rating')).toHaveTextContent('No reviews yet');
    expect(screen.queryByTestId('listing-highlights')).toBeNull();
  });

  it('shows prices, seasonal rules, minimum stay, deposit and house rules', async () => {
    show(APARTMENT);
    await render(<ListingScreen kind="apartment" {...props} />);
    expect(screen.getByText('Prices vary by date')).toBeTruthy();
    // U6: amounts in a column of lines use tabular figures.
    expect(screen.getByText('Christmas · 20 Dec – 2 Jan: ₦90,000 per night')).toHaveStyle({
      fontVariant: ['tabular-nums'],
    });
    expect(screen.getByText('2 nights')).toBeTruthy();
    expect(screen.getByText('₦50,000')).toBeTruthy();
    expect(screen.getByText('No parties & no smoking')).toBeTruthy();
    expect(screen.getByLabelText('80,000 naira per night')).toBeTruthy();
    expect(mockReviews).toHaveBeenCalledWith('apartment', ID, 10, { enabled: true });
    expect(screen.getByText('Book on bookhushly.com')).toBeTruthy();
    expect(allText()).not.toContain(PHONE);
  });
});

describe('apartment prices and reviews', () => {
  it('reads every amount as words', async () => {
    show(APARTMENT);
    await render(<ListingScreen kind="apartment" {...props} />);
    const prices = within(screen.getByTestId('prices'));
    expect(prices.getByLabelText('Per night, 80,000 naira per night')).toBeTruthy();
    expect(prices.getByLabelText('Per week, 500,000 naira per week')).toBeTruthy();
    expect(prices.getByLabelText('Caution deposit, 50,000 naira')).toBeTruthy();
    expect(
      prices.getByLabelText('Christmas · 20 Dec – 2 Jan, 90,000 naira per night'),
    ).toBeTruthy();
  });

  it('has no Prices heading with nothing under it', async () => {
    show({
      apartment: {
        ...APARTMENT.apartment,
        price_per_night: null,
        price_per_week: null,
        minimum_stay: 1,
        caution_deposit: null,
      },
      rules: [],
    });
    await render(<ListingScreen kind="apartment" {...props} />);
    expect(screen.queryByTestId('prices')).toBeNull();
    expect(screen.queryByText('Prices')).toBeNull();
  });

  it('offers Try again when the reviews fail to load', async () => {
    const refetch = jest.fn(() => Promise.resolve());
    mockReviews.mockReturnValue({ ...REVIEWS, reviews: [], total: 0, failed: true, refetch });
    show(APARTMENT);
    await render(<ListingScreen kind="apartment" {...props} />);
    expect(screen.getByText('Couldn’t load reviews — check your connection.')).toBeTruthy();
    await fireEvent.press(screen.getByText('Try again'));
    expect(refetch).toHaveBeenCalled();
  });

  it('a server-side reviews failure says try again, not the connection (U7)', async () => {
    mockReviews.mockReturnValue({
      ...REVIEWS,
      reviews: [],
      total: 0,
      failed: true,
      error: { kind: 'unknown', status: 500 },
    });
    show(APARTMENT);
    await render(<ListingScreen kind="apartment" {...props} />);
    expect(screen.getByText('Couldn’t load reviews — try again.')).toBeTruthy();
  });
});

describe('event', () => {
  it('shows date, venue, organizer, tickets and the price range, and never a price the checkout won’t charge', async () => {
    show(event());
    await render(<ListingScreen kind="event" {...props} />);
    expect(screen.getByTestId('event-soon')).toHaveTextContent('In 4 days, Ada');
    expect(screen.getByText('Saturday 17 October')).toBeTruthy();
    expect(screen.getByText('Starts at 7:00 pm')).toBeTruthy();
    expect(screen.getByText('Eko Hotel')).toBeTruthy();
    expect(screen.getByText('Lagos')).toBeTruthy();
    expect(screen.getByLabelText('Hosted by Eko Live')).toBeTruthy();
    expect(screen.queryByText(/Early bird/)).toBeNull();
    // D12 wording, the web's thresholds (50 by default; ≤ 15 is almost sold out).
    expect(within(screen.getByTestId('ticket-VIP')).getByText('Almost sold out')).toBeTruthy();
    expect(within(screen.getByTestId('ticket-Regular')).getByText('Few tickets left')).toBeTruthy();
    // K4: tiers at different prices lead with the lowest.
    const bar = within(screen.getByTestId('footer-summary'));
    expect(bar.getByText('Tickets from')).toBeTruthy();
    expect(bar.getByLabelText('10,000 naira')).toBeTruthy();
    await fireEvent.press(screen.getByText('Get tickets on bookhushly.com'));
    await fireEvent.press(screen.getByText('Continue'));
    expect(openBrowserAsync).toHaveBeenCalledWith(`https://bookhushly.com/services/${ID}`);
    // Events have no reviews in 4b: the query never runs.
    for (const call of mockReviews.mock.calls) expect(call[3]).toEqual({ enabled: false });
    expect(screen.queryByTestId('reviews')).toBeNull();
    expect(allText()).not.toContain(PHONE);
  });

  it('a guest is told how soon it is, without a name', async () => {
    mockProfile.name = null;
    show(event());
    await render(<ListingScreen kind="event" {...props} userId="" />);
    mockProfile.name = 'Ada Okafor';
    expect(screen.getByTestId('event-soon')).toHaveTextContent('In 4 days');
  });

  it('opens Maps, saves and shares from the page', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' });
    show(event());
    await render(<ListingScreen kind="event" {...props} />);
    await fireEvent.press(screen.getByLabelText('Directions to Eko Hotel, opens Maps'));
    expect(decodeURIComponent(open.mock.calls[0]?.[0] ?? '')).toContain('Eko Hotel, Lagos');
    await fireEvent.press(screen.getByTestId('listing-heart'));
    expect(SAVED.toggle).toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('listing-share'));
    expect(share).toHaveBeenCalled();
  });

  it('gives the refund deadline of the organiser’s policy, and nothing for a free event', async () => {
    show(event({ refund_policy: 'flexible' }));
    const { rerender } = await render(<ListingScreen kind="event" {...props} />);
    expect(screen.getByRole('header', { name: 'If your plans change' })).toBeTruthy();
    expect(screen.getByText('Full refund until Fri 16 Oct, 7:00 pm')).toBeTruthy();
    expect(screen.getByText('After that, 50% back until the day of the event')).toBeTruthy();
    show(event({ refund_policy: 'flexible', ticket_packages: [{ ...PKG, price: 0 }] }));
    await rerender(<ListingScreen kind="event" {...props} />);
    expect(screen.queryByTestId('event-refund')).toBeNull();
  });

  it('opens with the organiser’s first sentence, then the rest', async () => {
    show(event({ description: 'An evening of live jazz in Lagos. Seated tables all night.' }));
    await render(<ListingScreen kind="event" {...props} />);
    expect(screen.getByTestId('description-lead')).toHaveTextContent(
      'An evening of live jazz in Lagos.',
    );
    expect(screen.getByTestId('description')).toHaveTextContent('Seated tables all night.');
  });

  it('shows every poster whole and says which one', async () => {
    show(event({ media_urls: ['https://cdn.test/1.jpg', 'https://cdn.test/2.jpg'] }));
    await render(<ListingScreen kind="event" {...props} />);
    expect(
      screen.getByTestId('gallery-counter', { includeHiddenElements: true }),
    ).toHaveTextContent('1 of 2');
    // Whole: never cropped to fill its box.
    expect(posterFits(screen.getByTestId('gallery-photo-0'))).toEqual(['contain']);
    await fireEvent.press(screen.getByLabelText('Photo 2 of 2, Afrobeats night'));
    expect(screen.getByTestId('viewer-counter')).toHaveTextContent('2/2');
  });

  it.each([
    [
      'sold out',
      { ticket_packages: [{ ...PKG, remaining: 0 }] },
      'Sold out',
      'Every ticket type is gone.',
    ],
    [
      'started',
      // K4: the start (event_time) passed an hour ago, today.
      { event_date: '2026-10-13T00:00:00', event_time: '2026-10-13T10:00:00+00:00' },
      'Event started',
      'This event has started',
    ],
    ['not on sale', { active: false }, 'Not on sale', 'Tickets aren’t on sale right now'],
  ])('never offers tickets when %s', async (_, over, button, banner) => {
    show(event(over));
    await render(<ListingScreen kind="event" {...props} />);
    expect(screen.getByText(banner)).toBeTruthy();
    expect(screen.queryByText('Get tickets on bookhushly.com')).toBeNull();
    const book = screen.getByTestId('listing-book');
    expect(within(book).getByText(button)).toBeTruthy();
    expect(book).toBeDisabled();
    await fireEvent.press(book);
    expect(openBrowserAsync).not.toHaveBeenCalled();
    expect(screen.queryByText(WEB_NOTE)).toBeNull();
  });
});

describe('states', () => {
  it('a single-tier event shows a plain price, no ticket types, stock from the listing (K4)', async () => {
    show(
      event({
        price: 12000,
        remaining_tickets: 10,
        total_tickets: 100,
        ticket_packages: [
          { name: 'General', price: 12000, remaining: 0, total: 0, is_single_tier: true },
        ],
      }),
    );
    await render(<ListingScreen kind="event" {...props} />);
    expect(screen.queryByTestId('tickets')).toBeNull();
    expect(screen.getByLabelText('12,000 naira')).toBeTruthy();
    // Not "sold out" from the implicit tier's 0.
    expect(screen.queryByTestId('stock-state')).toBeNull();
    expect(screen.getByText('Get tickets on bookhushly.com')).toBeTruthy();
  });

  it('a hidden or missing listing is not available', async () => {
    show(null);
    await render(<ListingScreen kind="hotel" {...props} />);
    expect(screen.getByText('This listing isn’t available right now')).toBeTruthy();
    expect(screen.queryByTestId('listing-footer')).toBeNull();
  });

  it('a failed load offers a retry, never "not available"', async () => {
    show(undefined, true);
    await render(<ListingScreen kind="event" {...props} />);
    expect(screen.getByText('Couldn’t load this listing')).toBeTruthy();
    expect(screen.getByText('Check your connection and try again.')).toBeTruthy();
    expect(screen.queryByText('This listing isn’t available right now')).toBeNull();
  });
});

describe('in-app checkout (P2)', () => {
  it('event footer opens checkout when events switch on', async () => {
    Object.assign(mockSwitches, { events: true, payments: true });
    show(event());
    await render(<ListingScreen kind="event" {...props} />);
    expect(screen.queryByText('Get tickets on bookhushly.com')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Get tickets' }));
    expect(props.onCheckout).toHaveBeenCalledWith({ kind: 'event', listingId: ID });
    expect(openBrowserAsync).not.toHaveBeenCalled();
    expect(screen.queryByText(WEB_NOTE)).toBeNull();
  });

  it('a paid event keeps the web hand-off while payments are off', async () => {
    Object.assign(mockSwitches, { events: true, payments: false });
    show(event());
    await render(<ListingScreen kind="event" {...props} />);
    expect(screen.getByText('Get tickets on bookhushly.com')).toBeTruthy();
  });

  it('a free event books in the app with payments off', async () => {
    Object.assign(mockSwitches, { events: true, payments: false });
    show(event({ ticket_packages: [{ ...PKG, price: 0 }] }));
    await render(<ListingScreen kind="event" {...props} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Get tickets' }));
    expect(props.onCheckout).toHaveBeenCalledWith({ kind: 'event', listingId: ID });
  });

  it('a sold-out event never opens checkout', async () => {
    Object.assign(mockSwitches, { events: true, payments: true });
    show(event({ ticket_packages: [{ ...PKG, remaining: 0 }] }));
    await render(<ListingScreen kind="event" {...props} />);
    const book = screen.getByTestId('listing-book');
    expect(book).toBeDisabled();
    await fireEvent.press(book);
    expect(props.onCheckout).not.toHaveBeenCalled();
  });

  it('hotel footer keeps web hand-off while stays switch off', async () => {
    Object.assign(mockSwitches, { stays: false, events: true, payments: true });
    show(HOTEL);
    await render(<ListingScreen kind="hotel" {...props} />);
    expect(screen.getByText('Book on bookhushly.com')).toBeTruthy();
    expect(screen.queryByText('See rooms')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Select Deluxe king' })).toBeNull();
  });

  it('with stays on, the hotel footer chooses a room and a room opens checkout', async () => {
    Object.assign(mockSwitches, { stays: true, events: true, payments: true });
    show(HOTEL);
    await render(<ListingScreen kind="hotel" {...props} />);
    expect(screen.queryByText('Book on bookhushly.com')).toBeNull();
    // Rooms aren't laid out in tests: the page scrolls to its end instead (never silent).
    const toEnd = jest
      .spyOn(ScrollView.prototype, 'scrollToEnd')
      .mockImplementation(() => undefined);
    await fireEvent.press(screen.getByRole('button', { name: 'See rooms' }));
    expect(toEnd).toHaveBeenCalled();
    expect(props.onCheckout).not.toHaveBeenCalled();
    expect(openBrowserAsync).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: 'Select Deluxe king' }));
    expect(props.onCheckout).toHaveBeenCalledWith({
      kind: 'hotel',
      listingId: ID,
      roomTypeId: 'rt1',
    });
  });

  it('with stays on, an apartment books in the app', async () => {
    Object.assign(mockSwitches, { stays: true, events: true, payments: true });
    show(APARTMENT);
    await render(<ListingScreen kind="apartment" {...props} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Book' }));
    expect(props.onCheckout).toHaveBeenCalledWith({ kind: 'apartment', listingId: ID });
  });
});

describe('a production test listing (web #245)', () => {
  afterEach(() => {
    mockIsTest.value = false;
  });
  it('says so under the photos, and real listings say nothing', async () => {
    show(HOTEL);
    await render(<ListingScreen kind="hotel" {...props} />);
    expect(screen.queryByTestId('listing-test-notice')).toBeNull();
    mockIsTest.value = true;
    show(HOTEL);
    await render(<ListingScreen kind="hotel" {...props} />);
    expect(screen.getByTestId('listing-test-notice')).toHaveTextContent(
      'This is a test listing. Book it to try the app and pay with a Paystack test card. No real money is taken.',
    );
    // Bookable like any listing (owner, 2026-12-06); it pays in Paystack test mode.
    expect(
      within(screen.getByTestId('listing-footer')).queryByRole('button', { name: 'Test listing' }),
    ).toBeNull();
    expect(screen.getByText('Book on bookhushly.com')).toBeEnabled();
  });
});
