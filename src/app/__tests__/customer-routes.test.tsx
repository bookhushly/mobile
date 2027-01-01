import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react-native';
import type { ReactElement, ReactNode } from 'react';

import CustomerTabsLayout from '@/app/(customer)/(tabs)/_layout';
import CustomerLayout, { unstable_settings } from '@/app/(customer)/_layout';
import CheckInCodeRoute from '@/app/(customer)/check-in-code/[bookingId]';
import CheckoutRoute from '@/app/(customer)/checkout/[kind]/[listingId]';
import ListingRoute from '@/app/(customer)/listing/[kind]/[id]';
import MyBookingRoute from '@/app/(customer)/my-booking/[kind]/[id]';
import PayRoute from '@/app/(customer)/pay/[kind]/[bookingId]';
import TicketsRoute from '@/app/(customer)/tickets/[bookingId]';
import type { CheckoutTarget } from '@/features/customer/screens/ListingScreen';
import type { PayHandlers } from '@/features/customer/ui/BookingFrame';
import { useBrowseChoice } from '@/features/mode/hooks/useBrowseChoice';
import { ROUTE_HREF } from '@/features/mode/hooks/useRouteStore';
import { color } from '@/shared/theme';

type Options = Record<string, unknown>;
const mockNav: {
  tabs: Options | null;
  tabNames: string[];
  stack: Record<string, Options | undefined>;
  params: Record<string, unknown>;
} = { tabs: null, tabNames: [], stack: {}, params: {} };

const mockWidth = { current: 430 };
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: mockWidth.current, height: 700, scale: 2, fontScale: 1 }),
}));
const mockFocused = { current: true };
jest.mock('expo-router', () => {
  const Tabs = ({ screenOptions, children }: { screenOptions: Options; children: ReactNode }) => {
    mockNav.tabs = screenOptions;
    return children;
  };
  Tabs.Screen = function TabsScreen({ name }: { name: string }) {
    mockNav.tabNames.push(name);
    return null;
  };
  const Stack = ({ children }: { children?: ReactNode }) => children ?? null;
  Stack.Screen = function StackScreen({ name, options }: { name: string; options?: Options }) {
    mockNav.stack[name] = options;
    return null;
  };
  return {
    Tabs,
    Stack,
    router: { back: jest.fn(), canGoBack: () => true, replace: jest.fn(), push: jest.fn() },
    useLocalSearchParams: () => mockNav.params,
    useIsFocused: () => mockFocused.current,
  };
});
jest.mock('@/features/auth/hooks/useAuth', () => ({
  useAuth: (pick: (s: { state: { status: 'signedIn'; userId: string } }) => unknown) =>
    pick({ state: { status: 'signedIn', userId: 'u1' } }),
}));
const mockTour = jest.fn(
  (_userId: string | null): { seen: boolean | null; markSeen: () => void } => ({
    seen: true,
    markSeen: jest.fn(),
  }),
);
jest.mock('@/features/customer/hooks/useTourSeen', () => ({
  useTourSeen: (userId: string | null) => mockTour(userId),
}));

// The notifications primer has its own tests; here it stays closed so tab renders are counted once.
const mockPrimer = { open: false, accept: jest.fn(), dismiss: jest.fn() };
jest.mock('@/features/customer/hooks/useNotificationPrimer', () => ({
  useNotificationPrimer: () => mockPrimer,
}));
jest.mock('@/shared/platform/storage', () => {
  const { memoryKv: make } =
    jest.requireActual<typeof import('@/shared/lib/kv')>('@/shared/lib/kv');
  return { plainKv: make() };
});

// Resume has its own tests (hooks/__tests__); here only that the layout mounts it for the account.
jest.mock('@/features/customer/ui/PendingSaveNotice', () => ({
  PendingSaveNotice: () => null,
}));
const mockResume = jest.fn();
jest.mock('@/features/customer/hooks/useResumePayments', () => ({
  useResumePayments: (userId: string) => {
    mockResume(userId);
  },
}));

// The details screen is stubbed: this test is about the booking the route hands it.
const mockScreen: { booking?: unknown; pay?: PayHandlers } = {};
jest.mock('@/features/customer/screens/BookingScreen', () => ({
  BookingScreen: ({ booking, ...pay }: { booking: unknown } & PayHandlers) => {
    mockScreen.booking = booking;
    mockScreen.pay = pay;
    return null;
  },
}));

// The listing screen too: the route only parses the link and passes the account on.
const mockListing: { props?: unknown; onCheckout?: (to: CheckoutTarget) => void } = {};
jest.mock('@/features/customer/screens/ListingScreen', () => ({
  ListingScreen: (p: {
    kind: string;
    id: string;
    userId: string;
    onCheckout: (to: CheckoutTarget) => void;
  }) => {
    mockListing.props = { kind: p.kind, id: p.id, userId: p.userId };
    mockListing.onCheckout = p.onCheckout;
    return null;
  },
}));
jest.mock('@/features/auth/hooks/useSignOut', () => ({ useSignOut: () => jest.fn() }));

// The code screens too: the routes only parse the id and pass the raw page index on.
const mockCodes: { tickets?: unknown; checkIn?: unknown } = {};
jest.mock('@/features/customer/screens/TicketsScreen', () => ({
  TicketsScreen: (p: { userId: string; bookingId: string | null; index: unknown }) => {
    mockCodes.tickets = { userId: p.userId, bookingId: p.bookingId, index: p.index };
    return null;
  },
}));
jest.mock('@/features/customer/screens/CheckInCodeScreen', () => ({
  CheckInCodeScreen: (p: { userId: string; bookingId: string | null }) => {
    mockCodes.checkIn = { userId: p.userId, bookingId: p.bookingId };
    return null;
  },
}));

// Select and Pay too: the routes only hand over where Pay was reached from (A2a).
const mockCheckout: {
  onCreated?: (bookingId: string, free: boolean) => void;
  select?: { userId: string; modePending: boolean };
  pay?: { free: boolean; fromSelect: boolean };
} = {};
jest.mock('@/features/customer/screens/SelectScreen', () => ({
  SelectScreen: (p: {
    userId: string;
    modePending: boolean;
    onCreated: (bookingId: string, free: boolean) => void;
  }) => {
    mockCheckout.onCreated = p.onCreated;
    mockCheckout.select = { userId: p.userId, modePending: p.modePending };
    return null;
  },
}));
jest.mock('@/features/customer/screens/PayScreen', () => ({
  PayScreen: (p: { free: boolean; fromSelect: boolean }) => {
    mockCheckout.pay = { free: p.free, fromSelect: p.fromSelect };
    return null;
  },
}));

const ID = '0b6f1f4e-2c1a-4f6e-9a39-6f0e7d2b9c11';

beforeEach(() => {
  mockNav.tabs = null;
  mockNav.tabNames = [];
  mockNav.stack = {};
  mockNav.params = {};
  mockTour.mockClear();
  mockScreen.booking = undefined;
  mockCodes.tickets = undefined;
  mockCodes.checkIn = undefined;
  mockListing.props = undefined;
});

it.each([
  [true, true],
  [false, false],
])('Select: browsing %s means the mode is still pending: %s', async (browsing, pending) => {
  useBrowseChoice.setState({ browsing });
  mockNav.params = { kind: 'event', listingId: ID };
  await render(<CheckoutRoute />);
  expect(mockCheckout.select).toEqual({ userId: 'u1', modePending: pending });
  useBrowseChoice.setState({ browsing: null });
});

it('customer mode lands on the Explore tab (4b D1)', () => {
  expect(ROUTE_HREF.customer).toBe('/explore');
  expect(unstable_settings).toEqual({ initialRouteName: '(tabs)' });
});

it('has Explore, Saved, Bookings, Wallet and Account tabs, in that order, active in violet 700 with no wash', async () => {
  await render(<CustomerTabsLayout />);
  expect(mockNav.tabNames).toEqual(['explore', 'saved', 'bookings', 'balance', 'account']);
  expect(mockNav.tabs).toMatchObject({
    tabBarPosition: 'bottom',
    tabBarActiveTintColor: color.actionPressed,
    tabBarInactiveTintColor: color.textMuted,
  });
  expect(mockNav.tabs?.tabBarActiveBackgroundColor).toBeUndefined();
  // B6: labels scale with Dynamic Type, capped at 1.3×.
  const renderLabel = mockNav.tabs?.tabBarLabel as (p: {
    color: string;
    children: string;
  }) => ReactElement<{ maxScale?: number }>;
  expect(renderLabel({ color: color.linkText, children: 'Bookings' }).props.maxScale).toBe(1.3);
  // D15: the tour is on, so its marker is read for the signed-in user.
  expect(mockTour).toHaveBeenCalledWith('u1');
});

it.each([
  [320, 1.07],
  [375, 1.25],
  [430, 1.3],
])('on a %i pt wide phone all five labels fit: they grow up to %f×', async (width, scale) => {
  mockWidth.current = width;
  await render(<CustomerTabsLayout />);
  mockWidth.current = 430;
  const label = mockNav.tabs?.tabBarLabel as (p: {
    focused: boolean;
    children: string;
  }) => ReactElement<{ maxScale: number; style: object }>;
  expect(label({ focused: true, children: 'Bookings' }).props.maxScale).toBeCloseTo(scale, 2);
  // The router's own 5 pt beside each label is given back to it.
  expect(label({ focused: true, children: 'Bookings' }).props.style).toMatchObject({
    marginHorizontal: -5,
  });
});

it('after the tour, covers the tabs with the notifications primer when it is due', async () => {
  mockPrimer.open = true;
  await render(<CustomerTabsLayout />);
  expect(screen.getByTestId('primer-overlay')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Turn on notifications' })).toBeTruthy();
  mockPrimer.open = false;
});

it('shows the tour instead of the tabs to a user who hasn’t seen it', async () => {
  mockTour.mockReturnValueOnce({ seen: false, markSeen: jest.fn() });
  await render(<CustomerTabsLayout />);
  expect(mockNav.tabNames).toEqual([]);
  expect(screen.getByText('Find your place')).toBeTruthy();
});

it('while the tour marker is still being read, shows a neutral view, not the tabs (F2)', async () => {
  // The tabs (and Explore's fetches) would mount, then unmount if the tour turned out unseen.
  mockTour.mockReturnValueOnce({ seen: null, markSeen: jest.fn() });
  await render(<CustomerTabsLayout />);
  expect(mockNav.tabNames).toEqual([]);
  expect(screen.getByTestId('tour-gate-pending')).toBeTruthy();
  expect(screen.queryByText('Find your place')).toBeNull();
});

it('a listing link with a listing kind and a UUID opens the listing for the signed-in user', async () => {
  mockNav.params = { kind: 'event', id: ID };
  await render(<ListingRoute />);
  expect(mockListing.props).toEqual({ kind: 'event', id: ID, userId: 'u1' });
});

it('the listing opens checkout, with the room type for a hotel (P22)', async () => {
  const { router } = jest.requireMock<{ router: { push: jest.Mock } }>('expo-router');
  mockNav.params = { kind: 'hotel', id: ID };
  await render(<ListingRoute />);
  mockListing.onCheckout?.({ kind: 'hotel', listingId: ID, roomTypeId: 'rt1' });
  expect(router.push).toHaveBeenLastCalledWith({
    pathname: '/checkout/[kind]/[listingId]',
    params: { kind: 'hotel', listingId: ID, roomType: 'rt1' },
  });
  mockListing.onCheckout?.({ kind: 'event', listingId: ID });
  expect(router.push).toHaveBeenLastCalledWith({
    pathname: '/checkout/[kind]/[listingId]',
    params: { kind: 'event', listingId: ID },
  });
});

it.each<[string, Record<string, unknown>]>([
  ['an unknown kind', { kind: 'events', id: ID }],
  ['a non-UUID id', { kind: 'hotel', id: 'h1' }],
])('a listing link with %s is parsed before anything reads it', async (_, params) => {
  mockNav.params = params;
  await render(<ListingRoute />);
  expect(screen.getByText('This listing isn’t available right now')).toBeTruthy();
  expect(mockListing.props).toBeUndefined();
});

it('shows tickets and the check-in code full screen and drops customer data on leaving', async () => {
  const qc = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
  qc.setQueryData(['customer', 'u1', 'bookings'], { events: [] });
  qc.setQueryData(['desk', 'x'], 1);
  const { unmount } = await render(
    <QueryClientProvider client={qc}>
      <CustomerLayout />
    </QueryClientProvider>,
  );
  expect(mockNav.stack['tickets/[bookingId]']).toEqual({ presentation: 'fullScreenModal' });
  // Spec P5: open payments are resumed for the signed-in customer.
  expect(mockResume).toHaveBeenCalledWith('u1');
  expect(mockNav.stack['check-in-code/[bookingId]']).toEqual({ presentation: 'fullScreenModal' });
  expect(qc.getQueryData(['customer', 'u1', 'bookings'])).toBeDefined();
  await unmount();
  expect(qc.getQueryData(['customer', 'u1', 'bookings'])).toBeUndefined();
  expect(qc.getQueryData(['desk', 'x'])).toBe(1);
  qc.clear();
});

it('hands the details screen a parsed booking', async () => {
  mockNav.params = { kind: 'hotel', id: ID };
  await render(<MyBookingRoute />);
  expect(mockScreen.booking).toEqual({ kind: 'hotel', id: ID });
});

it.each([
  [{ review: '1' }, true, true],
  [{ review: '1' }, false, false],
  [{}, true, false],
])('params %j, in front %s: opens the review form: %s', async (extra, focused, expected) => {
  mockNav.params = { kind: 'hotel', id: ID, ...extra };
  mockFocused.current = focused;
  await render(<MyBookingRoute />);
  mockFocused.current = true;
  expect(mockScreen.pay).toHaveProperty('openReview', expected);
});

it('a review request is over once the screen has been left', async () => {
  mockNav.params = { kind: 'hotel', id: ID, review: '1' };
  const r = await render(<MyBookingRoute />);
  expect(mockScreen.pay).toHaveProperty('openReview', true);
  mockFocused.current = false;
  await r.rerender(<MyBookingRoute />);
  mockFocused.current = true;
  await r.rerender(<MyBookingRoute />);
  expect(mockScreen.pay).toHaveProperty('openReview', false);
});

it('Select hands a paid booking to Pay with from=select; a free one with free=1 only (A2a)', async () => {
  const { router } = jest.requireMock<{ router: { replace: jest.Mock } }>('expo-router');
  mockNav.params = { kind: 'event', listingId: ID };
  await render(<CheckoutRoute />);
  mockCheckout.onCreated?.('b1', false);
  expect(router.replace).toHaveBeenLastCalledWith({
    pathname: '/pay/[kind]/[bookingId]',
    params: { kind: 'event', bookingId: 'b1', from: 'select' },
  });
  mockCheckout.onCreated?.('b2', true);
  expect(router.replace).toHaveBeenLastCalledWith({
    pathname: '/pay/[kind]/[bookingId]',
    params: { kind: 'event', bookingId: 'b2', free: '1' },
  });
});

it('Pay reads from=select; anything else is not from Select (A2a)', async () => {
  mockNav.params = { kind: 'hotel', bookingId: ID, from: 'select' };
  await render(<PayRoute />);
  expect(mockCheckout.pay).toEqual({ free: false, fromSelect: true });
  mockNav.params = { kind: 'hotel', bookingId: ID, from: 'bookings' };
  await render(<PayRoute />);
  expect(mockCheckout.pay).toEqual({ free: false, fromSelect: false });
});

it('Pay now opens Review and Book again opens the listing (P21)', async () => {
  const { router } = jest.requireMock<{ router: { push: jest.Mock } }>('expo-router');
  mockNav.params = { kind: 'hotel', id: ID };
  await render(<MyBookingRoute />);
  mockScreen.pay?.onPay('hotel', ID);
  expect(router.push).toHaveBeenLastCalledWith({
    pathname: '/pay/[kind]/[bookingId]',
    params: { kind: 'hotel', bookingId: ID },
  });
  mockScreen.pay?.onBookAgain('hotel', 'ho1');
  expect(router.push).toHaveBeenLastCalledWith({
    pathname: '/listing/[kind]/[id]',
    params: { kind: 'hotel', id: 'ho1' },
  });
});

it.each<[string, Record<string, unknown>]>([
  ['an unknown kind', { kind: 'flight', id: ID }],
  ['a non-UUID id', { kind: 'event', id: 'e1' }],
  ['no params', {}],
])('a booking link with %s is no booking (null, no query)', async (_, params) => {
  mockNav.params = params;
  await render(<MyBookingRoute />);
  expect(mockScreen.booking).toBeNull();
});

it('the code routes hand their screens a parsed id (null when not a UUID)', async () => {
  mockNav.params = { bookingId: 'nope', index: '2' };
  await render(<TicketsRoute />);
  expect(mockCodes.tickets).toEqual({ userId: 'u1', bookingId: null, index: '2' });
  await render(<CheckInCodeRoute />);
  expect(mockCodes.checkIn).toEqual({ userId: 'u1', bookingId: null });
  mockNav.params = { bookingId: ID, index: '1' };
  await render(<TicketsRoute />);
  expect(mockCodes.tickets).toEqual({ userId: 'u1', bookingId: ID, index: '1' });
  await render(<CheckInCodeRoute />);
  expect(mockCodes.checkIn).toEqual({ userId: 'u1', bookingId: ID });
});
