import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { useState } from 'react';
import { AccessibilityInfo } from 'react-native';

import type { SavedInput } from '@/features/customer/api/savedDb';
import type { Category, Place } from '@/features/customer/domain/discover';
import { fromEvent, fromHotel, splitBookings } from '@/features/customer/domain/myBookings';
import { useExplorePlace } from '@/features/customer/hooks/useExplorePlace';
import { forgetFeaturedShown } from '@/features/customer/hooks/useFeaturedRail';
import { useListingsRail, type RailListings } from '@/features/customer/hooks/useListings';
import { useMyBookings } from '@/features/customer/hooks/useMyBookings';
import { useSaved, type Saved } from '@/features/customer/hooks/useSaved';
import { NOTICE_MS, NOTICE_READER_MS } from '@/features/customer/hooks/useSavedNotices';
import type { ApartmentItem, EventItem, HotelItem } from '@/features/customer/schemas/listings';
import { ExploreScreen } from '@/features/customer/screens/ExploreScreen';
import { customerDb } from '@/features/customer/api/customerDb';
import { refreshColors } from '@/shared/ui';

import { ev, ho, makeQueryClient, TODAY, wrapper } from '../../hooks/__tests__/customerTestUtils';

// Factories, not automocks: an automock loads the real module (supabase → native storage).
jest.mock('@/features/customer/hooks/useMyBookings', () => ({ useMyBookings: jest.fn() }));
jest.mock('@/features/customer/hooks/useSaved', () => ({ useSaved: jest.fn() }));
jest.mock('@/features/customer/hooks/useExplorePlace', () => ({ useExplorePlace: jest.fn() }));
jest.mock('@/features/customer/hooks/useListings', () => ({ useListingsRail: jest.fn() }));
jest.mock('@/features/customer/api/customerDb', () => ({
  customerDb: { events: jest.fn(), hotels: jest.fn(), apartments: jest.fn(), profile: jest.fn() },
}));
jest.mock('@/features/customer/offline/wallet', () => ({
  wallet: { save: jest.fn(), load: jest.fn(), generation: jest.fn() },
}));
jest.mock('@/shared/supabase/client', () => ({ supabase: { auth: { getSession: jest.fn() } } }));
jest.mock('@/shared/platform/storage', () => ({
  plainKv: { get: () => Promise.resolve(null), set: () => Promise.resolve() },
}));
let mockFocused = true;
jest.mock('expo-router', () => ({ useIsFocused: () => mockFocused }));
jest.mock('@/shared/api/instance', () => ({ clock: { serverNow: () => mockNow } }));
const mockNow = Date.parse('2026-10-13T11:00:00Z');

const mockMy = jest.mocked(useMyBookings);
const mockSaved = jest.mocked(useSaved);
const mockPlace = jest.mocked(useExplorePlace);
const mockListings = jest.mocked(useListingsRail);

const LAGOS: Place = { label: 'Lagos', state: 'Lagos' };

const HOTEL: HotelItem = {
  id: 'h1',
  title: 'Harbour Suites',
  location: 'Ikeja, Lagos',
  price: 0,
  media_urls: null,
  city: 'Ikeja',
  state: 'Lagos',
  avg_rating: null,
  review_count: 0,
  breakfast_offered: null,
  generator_available: null,
};
const APARTMENT: ApartmentItem = {
  id: 'a1',
  title: 'Lekki loft',
  location: 'Lekki',
  price: 30000,
  media_urls: null,
  city: 'Lagos',
  state: 'Lagos',
  area: 'Lekki',
  apartment_type: null,
  bedrooms: 2,
  bathrooms: 2,
  max_guests: 4,
  minimum_stay: 1,
  avg_rating: 4.5,
  review_count: 2,
  furnished: true,
};
const EVENT: EventItem = {
  id: 'e1',
  title: 'Afrobeats night',
  location: 'Eko Hotel',
  price: 5000,
  media_urls: null,
  vendor_name: null,
  event_date: '2026-10-17T00:00:00',
  event_time: '2026-10-17T18:00:00+00:00',
  low_stock_threshold: null,
};

type AnyListings = RailListings<HotelItem | ApartmentItem | EventItem>;
function listings(items: AnyListings['items'], over: Partial<AnyListings> = {}): AnyListings {
  return {
    items,
    loading: false,
    failed: false,
    error: null,
    retryAfterSec: null,
    totalCount: null,
    refetch: jest.fn(() => Promise.resolve()),
    ...over,
  };
}

let byCat: Record<Category, AnyListings>;

// A small stand-in for useSaved's optimistic state: saved keys, lastRemoved and undo.
let mockWriteError: Saved['writeError'] = null;
function useFakeSaved(): Saved {
  const [keys, setKeys] = useState<string[]>([]);
  const [lastRemoved, setLastRemoved] = useState<SavedInput | null>(null);
  const [writeError, setWriteError] = useState(mockWriteError);
  const k = (kind: string, id: string) => `${kind}:${id}`;
  return {
    items: [],
    ready: true,
    loading: false,
    error: false,
    refetch: jest.fn(() => Promise.resolve()),
    isSaved: (kind, id) => keys.includes(k(kind, id)),
    toggle: (item) => {
      const key = k(item.kind, item.listingId);
      if (keys.includes(key)) {
        setKeys(keys.filter((x) => x !== key));
        setLastRemoved(item);
      } else setKeys([...keys, key]);
      return Promise.resolve('ok');
    },
    lastRemoved,
    undo: () => {
      if (lastRemoved === null) return Promise.resolve(null);
      setKeys([...keys, k(lastRemoved.kind, lastRemoved.listingId)]);
      setLastRemoved(null);
      return Promise.resolve('ok');
    },
    dismissUndo: () => {
      setLastRemoved(null);
    },
    writeError,
    clearWriteError: () => {
      setWriteError(null);
    },
  };
}

function props() {
  return {
    userId: 'u1',
    onOpenSearch: jest.fn(),
    onOpenResults: jest.fn(),
    onOpenListing: jest.fn(),
    onShowTickets: jest.fn(),
    onShowCheckInCode: jest.fn(),
    onOpenBookings: jest.fn(),
    onOpenCarRental: jest.fn(),
    onOpenLogistics: jest.fn(),
    onOpenSecurity: jest.fn(),
    onPlanTrip: jest.fn(),
    onSignInAgain: jest.fn(),
  };
}

afterEach(() => {
  jest.useRealTimers();
});
beforeEach(() => {
  // Fake timers: FlatList's cell-batching timer otherwise fires between act() scopes.
  jest.useFakeTimers();
  jest.clearAllMocks();
  mockFocused = true;
  mockWriteError = null;
  jest.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockResolvedValue(false);
  byCat = {
    hotels: listings([HOTEL]),
    serviced_apartments: listings([APARTMENT]),
    events: listings([EVENT]),
  };
  mockListings.mockImplementation((cat) => byCat[cat]);
  mockMy.mockReturnValue({
    bookings: { today: [], upcoming: [], past: [] },
    today: TODAY,
    rows: null,
    saved: null,
    loading: false,
    error: false,
    refetch: jest.fn(() => Promise.resolve()),
  });
  mockSaved.mockImplementation(useFakeSaved);
  mockPlace.mockImplementation(() => {
    const [place, setPlace] = useState<Place | null>(LAGOS);
    return { place, setPlace };
  });
});

it('renders a rail per category with See all', async () => {
  const p = props();
  await render(<ExploreScreen {...p} />);
  expect(screen.getByRole('header', { name: 'Happening soon' })).toBeTruthy();
  expect(screen.getByRole('header', { name: 'Hotels in Lagos' })).toBeTruthy();
  expect(screen.getByRole('header', { name: 'Apartments in Lagos' })).toBeTruthy();
  expect(within(screen.getByTestId('rail-events')).getByText('Afrobeats night')).toBeTruthy();
  expect(within(screen.getByTestId('rail-events')).getByText('Sat 17 Oct · 7:00 pm')).toBeTruthy();
  expect(within(screen.getByTestId('rail-hotels')).getByText('Harbour Suites')).toBeTruthy();
  // Review Focus 2: a hotel with price 0.
  expect(within(screen.getByTestId('rail-hotels')).getByText('See rooms for prices')).toBeTruthy();
  expect(within(screen.getByTestId('rail-apartments')).getByText('Lekki loft')).toBeTruthy();

  expect(mockListings).toHaveBeenCalledWith('events', { q: '' }, { sort: 'top_rated' });
  await fireEvent.press(screen.getByRole('button', { name: 'See all, Hotels in Lagos' }));
  expect(p.onOpenResults).toHaveBeenCalledWith({ category: 'hotels', region: 'Lagos' });
  await fireEvent.press(screen.getByRole('button', { name: 'Events' }));
  expect(p.onOpenResults).toHaveBeenCalledWith({ category: 'events' });
  await fireEvent.press(screen.getByTestId('promo-weekend'));
  expect(p.onOpenResults).toHaveBeenLastCalledWith({ category: 'events', when: 'weekend' });
  await fireEvent.press(
    screen.getByRole('button', { name: 'Search hotels, apartments and events' }),
  );
  expect(p.onOpenSearch).toHaveBeenCalled();
  await fireEvent.press(screen.getByRole('button', { name: /^Lekki loft, Lekki, Lagos/ }));
  expect(p.onOpenListing).toHaveBeenCalledWith('apartment', 'a1');
});

it('a rail mounts two cards first (P4)', async () => {
  byCat.events = listings(
    ['e1', 'e2', 'e3', 'e4'].map((id) => ({ ...EVENT, id, title: `Event ${id}` })),
  );
  await render(<ExploreScreen {...props()} />);
  const rail = within(screen.getByTestId('rail-events'));
  expect(rail.getByText('Event e1')).toBeTruthy();
  expect(rail.getByText('Event e2')).toBeTruthy();
  expect(rail.queryByText('Event e3')).toBeNull();
});

it('a failed rail offers Try again; an empty rail keeps its heading over one line', async () => {
  byCat.hotels = listings([], { failed: true, error: { kind: 'validation' } });
  byCat.serviced_apartments = listings([]);
  await render(<ExploreScreen {...props()} />);
  // U7: not the connection's fault, so it doesn't say so.
  expect(
    within(screen.getByTestId('rail-hotels-error')).getByText('Couldn’t load — try again.'),
  ).toBeTruthy();
  await fireEvent.press(
    within(screen.getByTestId('rail-hotels-error')).getByRole('button', { name: 'Try again' }),
  );
  expect(byCat.hotels.refetch).toHaveBeenCalled();
  expect(screen.getByText('No apartments in Lagos yet.')).toBeTruthy();
  expect(screen.getByRole('header', { name: 'Apartments in Lagos' })).toBeTruthy();
  // Nothing to see all of.
  expect(screen.queryByRole('button', { name: 'See all, Apartments in Lagos' })).toBeNull();
  // The events rail is untouched by the others.
  expect(screen.getByText('Afrobeats night')).toBeTruthy();
});

it('a 429 waits before offering Try again', async () => {
  byCat.events = listings([], { failed: true, retryAfterSec: 10 });
  await render(<ExploreScreen {...props()} />);
  const err = screen.getByTestId('rail-events-error');
  expect(within(err).getByText(/Try again in a few seconds/)).toBeTruthy();
  expect(within(err).queryByRole('button', { name: 'Try again' })).toBeNull();
});

it('offline: one banner instead of three rail errors, the Today banner still shown (F7)', async () => {
  byCat.events = listings([], { failed: true, error: null });
  byCat.hotels = listings([], { failed: true, error: { kind: 'network' } });
  byCat.serviced_apartments = listings([], { failed: true, error: { kind: 'timeout' } });
  const tonight = ev({ id: 'b-today' });
  mockMy.mockReturnValue({
    bookings: splitBookings([
      fromEvent(
        {
          ...tonight,
          listing:
            tonight.listing === null
              ? null
              : {
                  ...tonight.listing,
                  event_date: `${TODAY}T00:00:00`,
                  event_time: `${TODAY}T18:00:00+00:00`,
                },
        },
        TODAY,
      ),
    ]),
    today: TODAY,
    rows: { events: [tonight], hotels: [], apartments: [] },
    saved: null,
    loading: false,
    error: false,
    refetch: jest.fn(() => Promise.resolve()),
  });
  await render(<ExploreScreen {...props()} />);
  const offline = screen.getByTestId('explore-offline');
  expect(within(offline).getByText('You’re offline — showing what’s saved.')).toBeTruthy();
  expect(screen.queryByTestId('rail-events-error')).toBeNull();
  expect(screen.queryByTestId('rail-hotels-error')).toBeNull();
  expect(screen.queryByTestId('rail-apartments-error')).toBeNull();
  expect(screen.getByTestId('today-banner')).toBeTruthy();
  await fireEvent.press(within(offline).getByRole('button', { name: 'Try again' }));
  expect(byCat.events.refetch).toHaveBeenCalled();
  expect(byCat.hotels.refetch).toHaveBeenCalled();
});

it('a server-side failure on one rail keeps the rails’ own errors', async () => {
  byCat.events = listings([], { failed: true, error: { kind: 'network' } });
  byCat.hotels = listings([], { failed: true, error: { kind: 'unavailable', status: 503 } });
  byCat.serviced_apartments = listings([], { failed: true, error: { kind: 'network' } });
  await render(<ExploreScreen {...props()} />);
  expect(screen.queryByTestId('explore-offline')).toBeNull();
  expect(screen.getByTestId('rail-hotels-error')).toBeTruthy();
});

it('shows the Today banner and its action opens the ticket', async () => {
  const tonight = ev({
    id: 'b-today',
    listing: {
      id: 'l2',
      title: 'Jazz at the lagoon',
      location: 'Lagos',
      media_urls: [],
      event_date: `${TODAY}T00:00:00`,
      event_end_date: null,
      event_time: `${TODAY}T18:00:00+00:00`,
      require_dynamic_ticket: true,
    },
  });
  mockMy.mockReturnValue({
    bookings: splitBookings([fromEvent(tonight, TODAY)]),
    today: TODAY,
    rows: { events: [tonight], hotels: [], apartments: [] },
    saved: null,
    loading: false,
    error: false,
    refetch: jest.fn(() => Promise.resolve()),
  });
  const p = props();
  await render(<ExploreScreen {...p} />);
  // Booking.com's upcoming-trip card: the name on its own line, what happens today under it.
  expect(screen.getByText('Jazz at the lagoon')).toBeTruthy();
  expect(screen.getByText('Your event starts at 7:00 pm')).toBeTruthy();
  await fireEvent.press(
    screen.getByRole('button', {
      name: 'Today: Your event starts at 7:00 pm, Jazz at the lagoon. Show ticket',
    }),
  );
  expect(p.onShowTickets).toHaveBeenCalledWith('b-today');
});

it('no Today banner without a booking today', async () => {
  await render(<ExploreScreen {...props()} />);
  expect(screen.queryByTestId('today-banner')).toBeNull();
});

it('the place chip changes the stays query', async () => {
  await render(<ExploreScreen {...props()} />);
  expect(mockListings).toHaveBeenCalledWith(
    'hotels',
    { q: '', state: 'Lagos' },
    { sort: 'newest' },
    { enabled: true },
  );
  await fireEvent.press(
    within(screen.getByTestId('rail-hotels')).getByRole('button', { name: 'Lagos. Change place' }),
  );
  await fireEvent.press(screen.getByRole('radio', { name: 'Abuja, Federal Capital Territory' }));
  expect(mockListings).toHaveBeenCalledWith(
    'serviced_apartments',
    { q: '', state: 'FCT' },
    { sort: 'newest' },
    { enabled: true },
  );
  expect(mockListings).toHaveBeenCalledWith(
    'hotels',
    { q: '', state: 'FCT' },
    { sort: 'newest' },
    { enabled: true },
  );
  expect(screen.getByRole('header', { name: 'Hotels in Abuja' })).toBeTruthy();

  await fireEvent.press(
    within(screen.getByTestId('rail-apartments')).getByRole('button', {
      name: 'Abuja. Change place',
    }),
  );
  await fireEvent.press(screen.getByRole('radio', { name: 'Port Harcourt, Rivers State' }));
  expect(mockListings).toHaveBeenCalledWith(
    'hotels',
    { q: '', city: 'Port Harcourt' },
    { sort: 'newest' },
    { enabled: true },
  );
});

it('car rentals, logistics, security and trips open their own flows, not results', async () => {
  const p = props();
  await render(<ExploreScreen {...p} />);
  const tiles = screen.getByTestId('explore-categories');
  await fireEvent.press(within(tiles).getByRole('button', { name: 'Car rentals' }));
  expect(p.onOpenCarRental).toHaveBeenCalled();
  await fireEvent.press(within(tiles).getByRole('button', { name: 'Send or move something, New' }));
  expect(p.onOpenLogistics).toHaveBeenCalled();
  await fireEvent.press(within(tiles).getByRole('button', { name: 'Hire security, New' }));
  expect(p.onOpenSecurity).toHaveBeenCalled();
  await fireEvent.press(within(tiles).getByRole('button', { name: 'Plan a trip, New' }));
  expect(p.onPlanTrip).toHaveBeenCalled();
  expect(p.onOpenResults).not.toHaveBeenCalled();
});

it('categories are tiles, and the place lives in the stays headings, tappable (U2)', async () => {
  await render(<ExploreScreen {...props()} />);
  const tiles = screen.getByTestId('explore-categories');
  expect(within(tiles).getByRole('button', { name: 'Hotels' })).toBeTruthy();
  expect(within(tiles).getByRole('button', { name: 'Events' })).toBeTruthy();
  expect(screen.queryByTestId('explore-place')).toBeNull();
  const hotels = screen.getByTestId('rail-hotels');
  expect(within(hotels).getByRole('header', { name: 'Hotels in Lagos' })).toBeTruthy();
  await fireEvent.press(within(hotels).getByRole('button', { name: 'Lagos. Change place' }));
  await fireEvent.press(screen.getByRole('radio', { name: 'Abuja, Federal Capital Territory' }));
  expect(screen.getByRole('header', { name: 'Apartments in Abuja' })).toBeTruthy();
});

it('nothing listed anywhere: one empty state that offers another place', async () => {
  byCat.events = listings([]);
  byCat.hotels = listings([]);
  byCat.serviced_apartments = listings([]);
  await render(<ExploreScreen {...props()} />);
  const empty = screen.getByTestId('explore-empty');
  expect(within(empty).getByText('Nothing listed in Lagos yet')).toBeTruthy();
  expect(screen.queryByTestId('rail-events')).toBeNull();
  await fireEvent.press(within(empty).getByRole('button', { name: 'Try another place' }));
  expect(screen.getByRole('radio', { name: 'Abuja, Federal Capital Territory' })).toBeTruthy();
});

it('pull to refresh uses the theme colours (U6)', async () => {
  await render(<ExploreScreen {...props()} />);
  // Element-valued props carry fiber cycles: skip anything already seen.
  const seen = new WeakSet<object>();
  const json = JSON.stringify(screen.toJSON(), (key, value: unknown) => {
    if (key === '_owner' || key === '_store') return undefined;
    if (typeof value === 'object' && value !== null) {
      if (seen.has(value)) return undefined;
      seen.add(value);
    }
    return value;
  });
  expect(json).toContain(`"tintColor":"${refreshColors.tintColor}"`);
  expect(json).toContain(`"colors":${JSON.stringify(refreshColors.colors)}`);
});

it('stays wait for the place before loading', async () => {
  mockPlace.mockReturnValue({ place: null, setPlace: jest.fn() });
  await render(<ExploreScreen {...props()} />);
  expect(mockListings).toHaveBeenCalledWith(
    'hotels',
    { q: '' },
    { sort: 'newest' },
    {
      enabled: false,
    },
  );
});

it('the heart saves, unsaves with Undo, and Undo saves again', async () => {
  await render(<ExploreScreen {...props()} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Save Harbour Suites' }));
  expect(
    screen.getByRole('button', { name: 'Remove Harbour Suites from saved', selected: true }),
  ).toBeTruthy();
  expect(screen.queryByTestId('saved-undo')).toBeNull();

  await fireEvent.press(screen.getByRole('button', { name: 'Remove Harbour Suites from saved' }));
  expect(screen.getByRole('button', { name: 'Save Harbour Suites', selected: false })).toBeTruthy();
  expect(screen.getByText('Removed Harbour Suites from saved.')).toBeTruthy();

  await fireEvent.press(screen.getByRole('button', { name: 'Undo' }));
  expect(screen.getByRole('button', { name: 'Remove Harbour Suites from saved' })).toBeTruthy();
  expect(screen.queryByTestId('saved-undo')).toBeNull();
});

it('a stale session on a heart offers Sign in again', async () => {
  mockSaved.mockImplementation(() => ({ ...useFakeSaved(), writeError: 'stale' }));
  const p = props();
  await render(<ExploreScreen {...p} />);
  expect(screen.getByText('Couldn’t save. Sign in again if this keeps happening.')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Sign in again' }));
  expect(p.onSignInAgain).toHaveBeenCalled();
});

it('the toggle sends the card snapshot', async () => {
  const toggle = jest.fn(() => Promise.resolve('ok' as const));
  mockSaved.mockImplementation(() => ({ ...useFakeSaved(), toggle }));
  await render(<ExploreScreen {...props()} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Save Lekki loft' }));
  expect(toggle).toHaveBeenCalledWith({
    listingId: 'a1',
    kind: 'apartment',
    title: 'Lekki loft',
    image: null,
    location: 'Lekki, Lagos',
  });
});

it('Today: a stay opens its check-in code', async () => {
  const stay = ho({ id: 'h-today' });
  mockMy.mockReturnValue({
    bookings: splitBookings([fromHotel(stay, TODAY)]),
    today: TODAY,
    rows: { events: [], hotels: [stay], apartments: [] },
    saved: null,
    loading: false,
    error: false,
    refetch: jest.fn(() => Promise.resolve()),
  });
  const p = props();
  await render(<ExploreScreen {...p} />);
  await fireEvent.press(
    screen.getByRole('button', {
      name: 'Today: Check-in today from 2:00 pm, Harbour Suites. Show check-in code',
    }),
  );
  expect(p.onShowCheckInCode).toHaveBeenCalledWith('h-today');
  expect(p.onShowTickets).not.toHaveBeenCalled();
});

it('pull to refresh refetches every rail, bookings and saved, and clears old notices', async () => {
  const refetchMy = jest.fn(() => Promise.resolve());
  mockMy.mockReturnValue({
    bookings: { today: [], upcoming: [], past: [] },
    today: TODAY,
    rows: null,
    saved: null,
    loading: false,
    error: false,
    refetch: refetchMy,
  });
  const refetchSaved = jest.fn(() => Promise.resolve());
  mockSaved.mockImplementation(() => ({ ...useFakeSaved(), refetch: refetchSaved }));
  await render(<ExploreScreen {...props()} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Save Harbour Suites' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Remove Harbour Suites from saved' }));
  expect(screen.getByTestId('saved-undo')).toBeTruthy();
  await pullToRefresh();
  expect(byCat.events.refetch).toHaveBeenCalled();
  expect(byCat.hotels.refetch).toHaveBeenCalled();
  expect(byCat.serviced_apartments.refetch).toHaveBeenCalled();
  expect(refetchMy).toHaveBeenCalled();
  expect(refetchSaved).toHaveBeenCalled();
  expect(screen.queryByTestId('saved-undo')).toBeNull();
});

it('See all from a city-only place sends the city', async () => {
  mockPlace.mockReturnValue({
    place: { label: 'Port Harcourt', city: 'Port Harcourt' },
    setPlace: jest.fn(),
  });
  const p = props();
  await render(<ExploreScreen {...p} />);
  await fireEvent.press(
    screen.getByRole('button', { name: 'See all, Apartments in Port Harcourt' }),
  );
  expect(p.onOpenResults).toHaveBeenCalledWith({
    category: 'serviced_apartments',
    city: 'Port Harcourt',
  });
});

// The pull gesture: the RefreshControl handed to Explore's scroll view (the host mock renders it
// without props, so it is read from the nearest ancestor that carries it).
async function pullToRefresh() {
  // Inside the scroll view (the search bar is pinned above it).
  let node = screen.getByTestId('explore-categories').parent;
  while (node !== null && node.props.refreshControl === undefined) node = node.parent;
  const control: unknown = node?.props.refreshControl;
  const onRefresh: unknown =
    typeof control === 'object' && control !== null
      ? Reflect.get(Reflect.get(control, 'props') ?? {}, 'onRefresh')
      : undefined;
  if (typeof onRefresh !== 'function') throw new Error('no RefreshControl');
  await act(async () => {
    Reflect.apply(onRefresh, undefined, []);
    await Promise.resolve();
  });
}

async function unsaveHarbour() {
  await fireEvent.press(screen.getByRole('button', { name: 'Save Harbour Suites' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Remove Harbour Suites from saved' }));
  expect(screen.getByTestId('saved-undo')).toBeTruthy();
}

it('the Undo banner goes after a few seconds', async () => {
  await render(<ExploreScreen {...props()} />);
  await unsaveHarbour();
  await act(async () => {
    await jest.advanceTimersByTimeAsync(NOTICE_MS - 1);
  });
  expect(screen.getByTestId('saved-undo')).toBeTruthy();
  await act(async () => {
    await jest.advanceTimersByTimeAsync(1);
  });
  expect(screen.queryByTestId('saved-undo')).toBeNull();
});

it('with a screen reader on, the Undo banner stays longer', async () => {
  jest.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockResolvedValue(true);
  await render(<ExploreScreen {...props()} />);
  await unsaveHarbour();
  await act(async () => {
    await jest.advanceTimersByTimeAsync(NOTICE_MS);
  });
  expect(screen.getByTestId('saved-undo')).toBeTruthy();
  await act(async () => {
    await jest.advanceTimersByTimeAsync(NOTICE_READER_MS - NOTICE_MS);
  });
  expect(screen.queryByTestId('saved-undo')).toBeNull();
});

it('leaving the screen dismisses the Undo banner', async () => {
  const view = await render(<ExploreScreen {...props()} />);
  await unsaveHarbour();
  mockFocused = false;
  await view.rerender(<ExploreScreen {...props()} />);
  expect(screen.queryByTestId('saved-undo')).toBeNull();
});

it('a transient save error goes after a few seconds; a stale one stays', async () => {
  mockWriteError = 'transient';
  const view = await render(<ExploreScreen {...props()} />);
  expect(screen.getByTestId('saved-transient')).toBeTruthy();
  await act(async () => {
    await jest.advanceTimersByTimeAsync(NOTICE_MS);
  });
  expect(screen.queryByTestId('saved-transient')).toBeNull();
  await view.unmount();

  mockWriteError = 'stale';
  await render(<ExploreScreen {...props()} />);
  await act(async () => {
    await jest.advanceTimersByTimeAsync(NOTICE_READER_MS * 2);
  });
  expect(screen.getByTestId('saved-stale')).toBeTruthy();
});

it('a saved list that can’t load says why the hearts are off', async () => {
  mockSaved.mockImplementation(() => ({ ...useFakeSaved(), ready: false, error: true }));
  await render(<ExploreScreen {...props()} />);
  expect(
    within(screen.getByTestId('saved-load-error')).getByText(
      'Couldn’t load your saved list — pull to refresh.',
    ),
  ).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Save Harbour Suites' })).toBeDisabled();
});

it('signed out: shows listings, no Today banner, and pull to refresh reads no bookings or profile', async () => {
  // The real account hooks, over a mocked database: the point is what they send.
  const real = {
    my: jest.requireActual<typeof import('@/features/customer/hooks/useMyBookings')>(
      '@/features/customer/hooks/useMyBookings',
    ),
    place: jest.requireActual<typeof import('@/features/customer/hooks/useExplorePlace')>(
      '@/features/customer/hooks/useExplorePlace',
    ),
  };
  mockMy.mockImplementation(real.my.useMyBookings);
  mockPlace.mockImplementation(real.place.useExplorePlace);
  const db = {
    events: jest.spyOn(customerDb, 'events'),
    hotels: jest.spyOn(customerDb, 'hotels'),
    apartments: jest.spyOn(customerDb, 'apartments'),
    profile: jest.spyOn(customerDb, 'profile'),
  };
  const qc = makeQueryClient();
  const p = { ...props(), userId: '' };
  await render(<ExploreScreen {...p} />, { wrapper: wrapper(qc) });
  expect(within(screen.getByTestId('rail-events')).getByText('Afrobeats night')).toBeTruthy();
  // With no profile to ask, the place falls back to Lagos.
  expect(await screen.findByRole('header', { name: 'Hotels in Lagos' })).toBeTruthy();
  expect(screen.queryByText(/^Today:/)).toBeNull();
  await pullToRefresh();
  expect(byCat.events.refetch).toHaveBeenCalled();
  expect(db.events).not.toHaveBeenCalled();
  expect(db.hotels).not.toHaveBeenCalled();
  expect(db.apartments).not.toHaveBeenCalled();
  expect(db.profile).not.toHaveBeenCalled();
  qc.clear();
});

// Web PR 263: the Featured rail leads, in the admins' order, and hides when there is nothing.
describe('Featured rail', () => {
  beforeEach(() => {
    forgetFeaturedShown();
  });
  const featuredBy = (byFeaturedCat: Partial<Record<Category, AnyListings>>) => {
    mockListings.mockImplementation((cat, _where, filters) =>
      filters.featured === true ? (byFeaturedCat[cat] ?? listings([])) : byCat[cat],
    );
  };

  it('asks for featured events anywhere and featured stays in the chosen place', async () => {
    await render(<ExploreScreen {...props()} />);
    expect(mockListings).toHaveBeenCalledWith(
      'events',
      { q: '' },
      { sort: 'newest', featured: true },
      { keepPrevious: true },
    );
    expect(mockListings).toHaveBeenCalledWith(
      'hotels',
      { q: '', state: 'Lagos' },
      { sort: 'newest', featured: true },
      { keepPrevious: true, enabled: true },
    );
  });

  it('shows featured listings first, merged by rank', async () => {
    featuredBy({
      events: listings([
        { ...EVENT, id: 'e9', title: 'Jazz on the lagoon', featured: true, featured_rank: 2 },
      ]),
      hotels: listings([
        { ...HOTEL, id: 'h9', title: 'Palm House', featured: true, featured_rank: 1 },
      ]),
    });
    await render(<ExploreScreen {...props()} />);
    const rail = within(screen.getByTestId('rail-featured'));
    expect(screen.getByRole('header', { name: 'Featured' })).toBeTruthy();
    const order = rail
      .getAllByText(/Jazz on the lagoon|Palm House/)
      .map((n) => (rail.queryByText('Palm House') === n ? 'Palm House' : 'Jazz on the lagoon'));
    expect(order).toEqual(['Palm House', 'Jazz on the lagoon']);
    expect(rail.queryByText('See all')).toBeNull();
  });

  it('is hidden when nothing is featured, while loading, or when the reads failed', async () => {
    featuredBy({});
    const view = await render(<ExploreScreen {...props()} />);
    expect(screen.queryByTestId('rail-featured')).toBeNull();

    featuredBy({ events: listings([], { loading: true }) });
    await view.rerender(<ExploreScreen {...props()} />);
    expect(screen.queryByTestId('rail-featured')).toBeNull();

    featuredBy({
      events: listings([], { failed: true }),
      hotels: listings([], { failed: true }),
      serviced_apartments: listings([], { failed: true }),
    });
    await view.rerender(<ExploreScreen {...props()} />);
    expect(screen.queryByTestId('rail-featured')).toBeNull();
    expect(screen.queryByTestId('rail-featured-error')).toBeNull();
  });
});
