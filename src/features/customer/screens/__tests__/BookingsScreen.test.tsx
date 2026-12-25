import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { openBrowserAsync } from 'expo-web-browser';
import type { ComponentProps } from 'react';
import { FlatList } from 'react-native';

import {
  fromApartment,
  fromEvent,
  fromHotel,
  splitBookings,
} from '@/features/customer/domain/myBookings';
import { useMyBookings, type BookingRows } from '@/features/customer/hooks/useMyBookings';
import { useUnreadCount } from '@/features/customer/hooks/useUnreadCount';
import type { WalletEntry } from '@/features/customer/offline/wallet';
import { color } from '@/shared/theme';
import type { CarRequest } from '@/features/customer/schemas/carRental';
import { useCarRequests } from '@/features/customer/hooks/useCarRequests';
import { BookingsScreen } from '@/features/customer/screens/BookingsScreen';
import { refreshColors } from '@/shared/ui';

import { ap, ev, ho, TODAY } from '../../hooks/__tests__/customerTestUtils';

// Factories, not automocks: an automock loads the real module (supabase → native storage).
// The incoming ticket requests have their own test (IncomingShares.test.tsx).
// Here it only marks where it is (and which request it was asked to highlight).
jest.mock('@/features/customer/ui/IncomingShares', () => {
  const { Text } = jest.requireActual<typeof import('react-native')>('react-native');
  const { createElement } = jest.requireActual<typeof import('react')>('react');
  return {
    ACCEPTED: 'Added to your tickets',
    IncomingShares: ({
      highlightId,
      onAccepted,
    }: {
      highlightId: string | null;
      onAccepted?: () => void;
    }) =>
      highlightId === null
        ? null
        : createElement(Text, { onPress: onAccepted }, `incoming:${highlightId}`),
  };
});
const mockPending = jest.fn<unknown[], []>(() => []);
jest.mock('@/features/customer/hooks/useTicketShares', () => ({
  useIncomingShares: () => ({ pending: mockPending(), loading: false, failed: false }),
}));
let mockTier: 'full' | 'none' = 'full';
jest.mock('@/shared/ui/motion', () => ({ useMotionTier: () => mockTier }));
jest.mock('expo-router', () => ({ useIsFocused: () => true }));
jest.mock('@/features/customer/hooks/useMyBookings', () => ({ useMyBookings: jest.fn() }));
jest.mock('@/features/customer/hooks/useUnreadCount', () => ({ useUnreadCount: jest.fn() }));
jest.mock('@/features/customer/hooks/useCarRequests', () => ({ useCarRequests: jest.fn() }));
jest.mock('@/features/customer/hooks/useSecurity', () => ({
  useSecurityRequests: () => ({ requests: [], loading: false, failed: false, refetch: jest.fn() }),
}));
jest.mock('@/features/customer/hooks/useLogistics', () => ({
  useLogisticsRequests: () => ({ requests: [], loading: false, failed: false, refetch: jest.fn() }),
}));
// The guest bookings card has its own test (BookingsClaim.test.tsx): here nothing is claimable.
jest.mock('@/features/customer/hooks/useClaim', () => ({
  CLAIM_RESEND_SEC: 60,
  useClaim: () => ({
    counts: { events: 0, hotels: 0, apartments: 0, total: 0 },
    blocked: null,
    countsError: false,
    state: { kind: 'idle' },
    send: jest.fn(),
    verify: jest.fn(),
    reset: jest.fn(),
  }),
}));
jest.mock('@/shared/api/instance', () => ({ clock: { serverNow: () => mockNow } }));
jest.mock('expo-web-browser', () => ({
  openBrowserAsync: jest.fn(() => Promise.resolve({ type: 'opened' })),
}));
const mockNow = Date.parse('2026-10-13T11:00:00Z');

const mockMy = jest.mocked(useMyBookings);
const mockUnread = jest.mocked(useUnreadCount);
const mockCars = jest.mocked(useCarRequests);

function cars(requests: CarRequest[]) {
  mockCars.mockReturnValue({
    requests,
    loading: false,
    failed: false,
    refetch: jest.fn(() => Promise.resolve()),
  });
}

function car(over: Partial<CarRequest>): CarRequest {
  return {
    id: 'c1',
    status: 'open',
    tripType: 'chauffeur',
    vehicleType: 'sedan',
    pickupState: 'Lagos',
    pickupAddress: 'Ikeja',
    destinationState: 'Ogun',
    destinationAddress: null,
    pickupDate: '2026-10-20',
    returnDate: '2026-10-22',
    pickupTime: null,
    passengers: 2,
    purpose: null,
    notes: null,
    pricingModel: null,
    urgent: false,
    expiresAt: '2026-10-16T11:00:00Z',
    createdAt: '2026-10-13T10:00:00Z',
    vendorCompletedAt: null,
    offerCount: 0,
    selectedVendor: null,
    selectedOffer: null,
    offers: [],
    ...over,
  };
}

type My = ReturnType<typeof useMyBookings>;

function ready(rows: BookingRows, over: Partial<My> = {}): My {
  const all = [
    ...rows.events.map((r) => fromEvent(r, TODAY)),
    ...rows.hotels.map((r) => fromHotel(r, TODAY)),
    ...rows.apartments.map((r) => fromApartment(r, TODAY)),
  ];
  const my: My = {
    bookings: splitBookings(all),
    today: TODAY,
    rows,
    saved: null,
    loading: false,
    error: false,
    refetch: jest.fn(() => Promise.resolve()),
    ...over,
  };
  mockMy.mockReturnValue(my);
  return my;
}

function unread(n: number) {
  mockUnread.mockReturnValue(n);
}

const tonight = ev({
  id: 'e-today',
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
const upcoming = ev();
const stayToday = ho();
const pastHidden = ap();
const unpaidToday = ap({
  id: 'a-today',
  check_in_date: TODAY,
  check_out_date: '2026-10-15',
  payment_status: 'pending',
  booking_status: 'pending',
});

type Props = ComponentProps<typeof BookingsScreen>;
function handlers(): Omit<Props, 'userId'> {
  return {
    email: 'ada@example.com',
    onOpenBooking: jest.fn(),
    onShowTickets: jest.fn(),
    onShowCheckInCode: jest.fn(),
    onOpenNotifications: jest.fn(),
    onOpenCarRequest: jest.fn(),
    onOpenLogisticsRequest: jest.fn(),
    onOpenSecurityRequest: jest.fn(),
    onBrowse: jest.fn(),
    onBrowseCategory: jest.fn(),
    onChatWithNora: jest.fn(),
    onHelp: jest.fn(),
    onOpenTrips: jest.fn(),
  };
}

// Fake timers: FlatList's cell-batching timer otherwise fires between act() scopes.
afterEach(() => {
  jest.useRealTimers();
});
beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  unread(0);
  cars([]);
});

it('lists car requests with their status in words, upcoming and past apart', async () => {
  ready({ events: [upcoming], hotels: [], apartments: [] });
  cars([
    car({ id: 'c1', offerCount: 3 }),
    car({ id: 'c2', status: 'expired', destinationState: null }),
  ]);
  const h = handlers();
  await render(<BookingsScreen userId="u1" {...h} />);
  expect(screen.getByRole('tab', { name: 'Upcoming (2)', selected: true })).toBeTruthy();
  const row = screen.getByRole('button', {
    name: 'Car · Lagos → Ogun, Tue 20 → Thu 22 Oct, 3 quotes to compare',
  });
  await fireEvent.press(row);
  expect(h.onOpenCarRequest).toHaveBeenCalledWith('c1');

  await fireEvent.press(screen.getByRole('tab', { name: 'Past (1)' }));
  expect(screen.getByText('No quotes this time')).toBeTruthy();
  // A past car request fills the segment: it never also says "No past bookings".
  expect(screen.queryByText('No past bookings')).toBeNull();
});

it('splits upcoming and past with counts, and a row opens its booking', async () => {
  ready({ events: [upcoming], hotels: [], apartments: [pastHidden] });
  const h = handlers();
  await render(<BookingsScreen userId="u1" {...h} />);
  expect(screen.getByRole('tab', { name: 'Upcoming (1)', selected: true })).toBeTruthy();
  expect(screen.getByText('Afrobeats night')).toBeTruthy();
  expect(screen.getByText('Tue 20 Oct · 7:00 pm')).toBeTruthy();
  expect(screen.getByText('In 7 days')).toBeTruthy();
  expect(screen.getByText('Confirmed')).toBeTruthy();

  await fireEvent.press(screen.getByRole('tab', { name: 'Past (1)' }));
  expect(screen.queryByText('Afrobeats night')).toBeNull();
  // C4: a hidden listing lists as its kind word, with its dates and status.
  const row = screen.getByRole('button', { name: /^Apartment stay, 1–/ });
  expect(screen.getByText('Details aren’t available right now')).toBeTruthy();
  expect(screen.getByText('Checked out')).toBeTruthy();
  await fireEvent.press(row);
  expect(h.onOpenBooking).toHaveBeenCalledWith('apartment', 'a1');
});

it('a row thumbnail sits on a wash while it loads and recycles per booking', async () => {
  const base = ev();
  const withImage = ev({
    listing: base.listing && {
      ...base.listing,
      media_urls: ['https://x.supabase.co/storage/v1/object/public/a.jpg'],
    },
  });
  ready({ events: [withImage], hotels: [], apartments: [] });
  await render(<BookingsScreen userId="u1" {...handlers()} />);
  const thumb = screen.getByTestId(`booking-thumb-${withImage.id}`);
  expect(thumb).toHaveStyle({ backgroundColor: color.wash });
  expect(thumb.props.recyclingKey).toBe(withImage.id);
});

it('leads with a Today rail: one button each, and the card itself opens the booking', async () => {
  ready({ events: [tonight, upcoming], hotels: [stayToday], apartments: [unpaidToday] });
  const h = handlers();
  await render(<BookingsScreen userId="u1" {...h} />);
  expect(screen.getByRole('tab', { name: 'Upcoming (1)' })).toBeTruthy();
  // One primary action on screen: the first Today card's (the 2 pm check-in); later ones are
  // tonal, and there are no outlined or ghost buttons.
  const hotel = screen.getByRole('button', { name: 'Show check-in code, Harbour Suites' });
  const event = screen.getByRole('button', { name: 'Show tickets, Jazz at the lagoon' });
  expect(hotel).toHaveStyle({ backgroundColor: color.actionFill });
  expect(event).toHaveStyle({ backgroundColor: color.wash });
  await fireEvent.press(screen.getByRole('button', { name: 'Show tickets, Jazz at the lagoon' }));
  expect(h.onShowTickets).toHaveBeenCalledWith('e-today');
  await fireEvent.press(screen.getByRole('button', { name: 'Show check-in code, Harbour Suites' }));
  expect(h.onShowCheckInCode).toHaveBeenCalledWith('h1');
  await fireEvent.press(screen.getByRole('button', { name: 'Finish paying, Apartment stay' }));
  expect(h.onOpenBooking).toHaveBeenCalledWith('apartment', 'a-today');
  await fireEvent.press(
    screen.getByRole('button', { name: /^Booking details, Harbour Suites, Today/ }),
  );
  expect(h.onOpenBooking).toHaveBeenCalledWith('hotel', 'h1');
});

it('saved bookings say so, and a saved ticket still shows from the Today card', async () => {
  const refetch = jest.fn(() => Promise.resolve());
  const b = fromEvent(tonight, TODAY);
  const entry: WalletEntry = {
    ...b,
    tickets: [
      {
        id: 't1',
        index: 1,
        total: 1,
        type: 'Regular',
        seat: null,
        admittedAt: null,
        printUrl: 'https://bookhushly.com/t/t1',
        away: null,
      },
    ],
    liveOnly: true,
  };
  mockMy.mockReturnValue({
    bookings: { today: [entry], upcoming: [], past: [] },
    today: TODAY,
    rows: null,
    saved: { savedAt: Date.parse('2026-10-13T09:42:00Z') },
    loading: false,
    error: false,
    refetch,
  });
  const h = handlers();
  await render(<BookingsScreen userId="u1" {...h} />);
  expect(screen.getByText('Saved bookings')).toBeTruthy();
  expect(screen.getByText('Updated today, 10:42 am')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Refresh' }));
  expect(refetch).toHaveBeenCalledTimes(1);
  await fireEvent.press(screen.getByRole('button', { name: 'Show tickets, Jazz at the lagoon' }));
  expect(h.onShowTickets).toHaveBeenCalledWith('e-today');
});

it('with no bookings at all, explains and offers Explore in the app (F3)', async () => {
  ready({ events: [], hotels: [], apartments: [] });
  const h = handlers();
  await render(<BookingsScreen userId="u1" {...h} />);
  expect(screen.getByText('No bookings yet')).toBeTruthy();
  expect(screen.getByText('Stays and events you book will show up here')).toBeTruthy();
  // Nothing to claim: no guest bookings card.
  expect(screen.queryByTestId('claim-card')).toBeNull();
  expect(screen.queryByRole('tab')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Browse' }));
  expect(h.onBrowse).toHaveBeenCalled();
  await fireEvent.press(screen.getByRole('button', { name: 'Apartments' }));
  expect(h.onBrowseCategory).toHaveBeenCalledWith('serviced_apartments');
  await fireEvent.press(screen.getByTestId('bookings-trips'));
  expect(h.onOpenTrips).toHaveBeenCalledTimes(1);
  expect(screen.getByRole('button', { name: 'Notifications' })).toBeTruthy();
  expect(openBrowserAsync).not.toHaveBeenCalled();
});

it('with only past bookings, upcoming says none', async () => {
  ready({ events: [], hotels: [], apartments: [pastHidden] });
  await render(<BookingsScreen userId="u1" {...handlers()} />);
  expect(screen.getByText('No upcoming bookings')).toBeTruthy();
  expect(screen.queryByText('No bookings yet')).toBeNull();
});

it('shows skeletons, then an error with Try again when nothing loaded and nothing saved', async () => {
  const refetch = jest.fn(() => Promise.resolve());
  const base = { today: TODAY, rows: null, saved: null, bookings: null, refetch };
  mockMy.mockReturnValue({ ...base, loading: true, error: false });
  await render(<BookingsScreen userId="u1" {...handlers()} />);
  expect(screen.getByLabelText('Loading')).toBeTruthy();
  mockMy.mockReturnValue({ ...base, loading: false, error: true });
  const h = handlers();
  await render(<BookingsScreen userId="u1" {...h} />);
  expect(screen.getByText('Your bookings are safe')).toBeTruthy();
  expect(screen.getByText(/We couldn’t load them just now/)).toBeTruthy();
  expect(screen.queryByText('No bookings yet')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: /^Chat with Nora/ }));
  expect(h.onChatWithNora).toHaveBeenCalledTimes(1);
  await fireEvent.press(screen.getByRole('button', { name: /^Help centre/ }));
  expect(h.onHelp).toHaveBeenCalledTimes(1);
  await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
  expect(refetch).toHaveBeenCalledTimes(1);
});

it('a request named by a push shows while the bookings load or after they fail', async () => {
  const base = {
    today: TODAY,
    rows: null,
    saved: null,
    bookings: null,
    refetch: jest.fn(() => Promise.resolve()),
  };
  mockMy.mockReturnValue({ ...base, loading: true, error: false });
  await render(<BookingsScreen userId="u1" {...handlers()} highlightShareId="s1" />);
  expect(screen.getByText('incoming:s1')).toBeTruthy();
  mockMy.mockReturnValue({ ...base, loading: false, error: true });
  await render(<BookingsScreen userId="u1" {...handlers()} highlightShareId="s1" />);
  expect(screen.getByText('incoming:s1')).toBeTruthy();
  expect(screen.getByText('Your bookings are safe')).toBeTruthy();
});

it.each([
  ['full', true],
  ['none', false],
] as const)('scrolls to the request with motion tier %s: animated %s', async (tier, animated) => {
  mockTier = tier;
  const scroll = jest.spyOn(FlatList.prototype, 'scrollToOffset');
  ready({ events: [upcoming], hotels: [], apartments: [] });
  await render(<BookingsScreen userId="u1" {...handlers()} highlightShareId="s1" />);
  expect(scroll).toHaveBeenCalledWith({ offset: 0, animated });
  scroll.mockRestore();
  mockTier = 'full';
});

it('the bell says how many are unread and opens notifications', async () => {
  ready({ events: [upcoming], hotels: [], apartments: [] });
  const h = handlers();
  await render(<BookingsScreen userId="u1" {...h} />);
  expect(screen.getByRole('button', { name: 'Notifications' })).toBeTruthy();
  unread(3);
  await render(<BookingsScreen userId="u1" {...h} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Notifications, 3 unread' }));
  expect(h.onOpenNotifications).toHaveBeenCalledTimes(1);
});

it('an empty saved copy never claims there are no bookings (C17)', async () => {
  mockMy.mockReturnValue({
    bookings: { today: [], upcoming: [], past: [] },
    today: TODAY,
    rows: null,
    saved: { savedAt: Date.parse('2026-10-13T09:42:00Z') },
    loading: false,
    error: false,
    refetch: jest.fn(() => Promise.resolve()),
  });
  await render(<BookingsScreen userId="u1" {...handlers()} />);
  expect(screen.getByText('No saved upcoming bookings')).toBeTruthy();
  expect(screen.getByText('Pull to refresh when you’re back online')).toBeTruthy();
  expect(screen.queryByText('No bookings yet')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Browse' })).toBeNull();
});

it('while saved, Past has no count and says it shows once back online', async () => {
  const b = fromEvent(upcoming, TODAY);
  mockMy.mockReturnValue({
    bookings: { today: [], upcoming: [b], past: [] },
    today: TODAY,
    rows: null,
    saved: { savedAt: Date.parse('2026-10-13T09:42:00Z') },
    loading: false,
    error: false,
    refetch: jest.fn(() => Promise.resolve()),
  });
  await render(<BookingsScreen userId="u1" {...handlers()} />);
  expect(screen.getByRole('tab', { name: 'Upcoming (1)' })).toBeTruthy();
  expect(screen.queryByRole('tab', { name: /^Past \(/ })).toBeNull();
  await fireEvent.press(screen.getByRole('tab', { name: 'Past' }));
  expect(screen.getByText('Past bookings show when you’re back online')).toBeTruthy();
  expect(screen.queryByText('No past bookings')).toBeNull();
});

// The host tree as text; element-valued props (a header's `left`) carry fiber cycles, so skip them.
function hostJson(tree: unknown): string {
  const seen = new WeakSet<object>();
  return JSON.stringify(tree, (key, value: unknown) => {
    if (key === '_owner' || key === '_store') return undefined;
    if (typeof value === 'object' && value !== null) {
      if (seen.has(value)) return undefined;
      seen.add(value);
    }
    return value;
  });
}

it('pull to refresh uses the theme colours', async () => {
  ready({ events: [upcoming], hotels: [], apartments: [] });
  await render(<BookingsScreen userId="u1" {...handlers()} />);
  const json = hostJson(screen.toJSON());
  expect(json).toContain(`"tintColor":"${refreshColors.tintColor}"`);
  expect(json).toContain(`"colors":${JSON.stringify(refreshColors.colors)}`);
  expect(json).toContain(`"progressBackgroundColor":"${refreshColors.progressBackgroundColor}"`);
});

it('a failed car rentals load says so and retries, and never reads as no bookings', async () => {
  ready({ events: [], hotels: [], apartments: [] });
  const refetch = jest.fn(() => Promise.resolve());
  mockCars.mockReturnValue({ requests: null, loading: false, failed: true, refetch });
  await render(<BookingsScreen userId="u1" {...handlers()} />);
  expect(screen.getByTestId('cars-failed')).toBeTruthy();
  expect(screen.getByText('Car rentals')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
  expect(refetch).toHaveBeenCalledTimes(1);
  expect(screen.queryByText('No bookings yet')).toBeNull();
});

it('car requests sit among the bookings in date order, not above them', async () => {
  ready({ events: [upcoming], hotels: [], apartments: [] });
  cars([
    car({ id: 'soon', pickupDate: '2026-10-15', returnDate: '2026-10-16' }),
    car({ id: 'later', pickupDate: '2026-11-02', returnDate: '2026-11-03' }),
  ]);
  await render(<BookingsScreen userId="u1" {...handlers()} />);
  const names = screen
    .getAllByRole('button')
    .map((b) => String(b.props.accessibilityLabel ?? ''))
    .filter((n) => n.startsWith('Car ·') || n.startsWith('Afrobeats'));
  expect(
    names.map((n) => (n.startsWith('Afrobeats') ? 'event' : n.includes('15') ? 'soon' : 'later')),
  ).toEqual(['soon', 'event', 'later']);
});

const NONE: BookingRows = { events: [], hotels: [], apartments: [] };

it('a first ticket accepted on the empty page is still confirmed once the list replaces it', async () => {
  ready(NONE);
  const h = handlers();
  const r = await render(<BookingsScreen userId="u1" {...h} highlightShareId="s1" />);
  expect(screen.getByText('No bookings yet')).toBeTruthy();
  await fireEvent.press(screen.getByText('incoming:s1'));
  // The empty page's own request row says it; nothing is said twice.
  expect(screen.queryByTestId('accepted-notice')).toBeNull();
  ready({ ...NONE, events: [upcoming] });
  await r.rerender(<BookingsScreen userId="u1" {...h} highlightShareId="s1" />);
  expect(screen.queryByText('No bookings yet')).toBeNull();
  expect(screen.getByText('Added to your tickets')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Dismiss' }));
  expect(screen.queryByText('Added to your tickets')).toBeNull();
});

it('waits for the requests before choosing between the list and the empty page', async () => {
  ready(NONE);
  mockCars.mockReturnValue({
    requests: null,
    loading: true,
    failed: false,
    refetch: jest.fn(() => Promise.resolve()),
  });
  await render(<BookingsScreen userId="u1" {...handlers()} />);
  expect(screen.getByLabelText('Loading')).toBeTruthy();
  expect(screen.queryByRole('tab', { name: /^Upcoming/ })).toBeNull();
  expect(screen.queryByText('No bookings yet')).toBeNull();
});

it('Try again comes back when a refresh can’t finish offline', async () => {
  mockMy.mockReturnValue({
    bookings: null,
    today: TODAY,
    rows: null,
    saved: null,
    loading: false,
    error: true,
    refetch: jest.fn(() => new Promise<void>(() => undefined)),
  });
  await render(<BookingsScreen userId="u1" {...handlers()} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
  expect(screen.getByRole('button', { name: 'Try again' })).toBeDisabled();
  await act(async () => {
    await jest.advanceTimersByTimeAsync(8000);
  });
  expect(screen.getByRole('button', { name: 'Try again' })).toBeEnabled();
});

it('Browse gives up its violet while a friend’s request waits for an answer', async () => {
  ready(NONE);
  await render(<BookingsScreen userId="u1" {...handlers()} />);
  expect(screen.getByRole('button', { name: 'Browse' })).toHaveStyle({
    backgroundColor: color.actionFill,
  });
  mockPending.mockReturnValue([{ id: 's1' }]);
  await render(<BookingsScreen userId="u1" {...handlers()} />);
  expect(screen.getByRole('button', { name: 'Browse' })).not.toHaveStyle({
    backgroundColor: color.actionFill,
  });
  mockPending.mockReturnValue([]);
});
