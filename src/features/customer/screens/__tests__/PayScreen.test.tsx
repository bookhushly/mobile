import { PAYMENT_TAKEN } from '@/features/customer/domain/checkout/walletPay';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { AccessibilityInfo, BackHandler, Dimensions, ScrollView } from 'react-native';

import type { FlowState } from '@/features/customer/domain/checkout/paymentFlow';
import { useBooking } from '@/features/customer/hooks/useBooking';
import { useServiceCharge } from '@/features/customer/hooks/useCheckoutData';
import { usePayment, type ReviewCancel } from '@/features/customer/hooks/usePayment';
import type { CheckoutEntry } from '@/features/customer/offline/checkoutStore';
import { eventBookingRow, hotelBookingRow } from '@/features/customer/schemas/bookings';
import { sentNotice } from '@/features/customer/hooks/sentNotice';
import { useSignInPrompt } from '@/features/customer/hooks/useSignInPrompt';
import { PayScreen } from '@/features/customer/screens/PayScreen';
import type { WalletWay } from '@/features/customer/hooks/useWalletWay';

// Factories, not automocks: an automock loads the real module (supabase → native storage).
const mockWay = jest.fn<WalletWay, unknown[]>();
jest.mock('@/features/customer/hooks/useWalletWay', () => ({
  useWalletWay: (...asked: unknown[]) => mockWay(...asked),
}));
const WAY: WalletWay = {
  choice: null,
  picked: 'card',
  pick: jest.fn(),
  step: null,
  hasMoney: false,
  settled: true,
  updating: false,
  credited: null,
  add: jest.fn(),
};
jest.mock('@/features/customer/hooks/usePayment', () => ({ usePayment: jest.fn() }));
jest.mock('@/features/customer/hooks/useBooking', () => ({ useBooking: jest.fn() }));
jest.mock('@/features/customer/hooks/useProfile', () => ({
  useProfile: () => ({ profile: { name: 'Ada Okafor' } }),
}));
const mockListing: { data: unknown } = { data: undefined };
jest.mock('@/features/customer/hooks/useListing', () => ({ useListing: () => mockListing }));
jest.mock('@/features/customer/hooks/useServerNow', () => ({
  useServerMinute: () => Date.parse('2026-10-21T09:00:00Z'),
}));
jest.mock('@/features/customer/hooks/useCheckoutData', () => ({ useServiceCharge: jest.fn() }));
const mockDrop = jest.fn((_u: string, _k: string, _id: string) => Promise.resolve());
jest.mock('@/features/customer/offline/checkoutStore', () => ({
  checkoutStore: { drop: (u: string, k: string, id: string) => mockDrop(u, k, id) },
}));
const mockCue = jest.fn();
jest.mock('@/shared/platform/feedback', () => ({
  createFeedback: () => ({ cue: mockCue }),
}));
const mockFlags = { payments: true };
jest.mock('@/shared/config/features', () => ({
  get CHECKOUT_PAYMENTS_ENABLED() {
    return mockFlags.payments;
  },
}));
// Its own tests: hooks/__tests__/paymentNow.
const mockPaymentNow = jest.fn(() => Promise.resolve('clear'));
jest.mock('@/features/customer/hooks/paymentNow', () => ({
  paymentNow: () => mockPaymentNow(),
}));
const mockOpenWeb = jest.fn();
const mockOpenMaps = jest.fn();
jest.mock('@/features/customer/ui/links', () => ({
  WEB_DASHBOARD: 'https://bookhushly.com/dashboard/customer',
  openWeb: (url: string) => {
    mockOpenWeb(url);
  },
  openMaps: (query: string) => {
    mockOpenMaps(query);
  },
}));
type Removal = { preventDefault: jest.Mock };
const mockListeners = new Map<string, (e: Removal) => void>();
jest.mock('expo-router', () => ({
  useNavigation: () => mockNavigation,
  useIsFocused: () => true,
}));
// As in SelectScreen.test: the native bar can hang the next test after fake timers.
jest.mock('expo-status-bar', () => ({ StatusBar: () => null }));
const mockNavigation = {
  addListener: (name: string, cb: (e: Removal) => void) => {
    mockListeners.set(name, cb);
    return () => {
      if (mockListeners.get(name) === cb) mockListeners.delete(name);
    };
  },
};

const mockPayment = jest.mocked(usePayment);
const mockBooking = jest.mocked(useBooking);
const mockCharge = jest.mocked(useServiceCharge);

const ID = '0b6f1f4e-2c1a-4f6e-9a39-6f0e7d2b9c11';
const CREATED = '2026-10-21T09:00:00Z';

const HOTEL_ROW = hotelBookingRow.parse({
  id: ID,
  refund_policy: null,
  booked_check_in_time: null,
  check_in_date: '2026-10-24',
  check_out_date: '2026-10-27',
  adults: 2,
  children: 0,
  payment_status: 'pending',
  total_amount: 100000,
  booking_status: 'confirmed',
  checked_in: false,
  checked_in_at: null,
  checked_out_at: null,
  check_in_code: null,
  created_at: CREATED,
  hotel: {
    id: 'h1',
    name: 'Harbour Suites',
    city: 'Lagos',
    state: 'Lagos',
    address: null,
    image_urls: null,
    check_in_time: '14:00',
    check_out_time: null,
  },
  room_type: { id: 'rt1', name: 'Deluxe king' },
});

const EVENT_ROW = eventBookingRow.parse({
  id: ID,
  status: 'pending',
  payment_status: 'pending',
  total_amount: 20000,
  booking_date: '2026-10-21',
  booking_time: null,
  guests: 2,
  ticket_details: { VIP: 2 },
  seat_assignments: null,
  created_at: CREATED,
  listing: {
    id: 'l1',
    title: 'Lagos Jazz Night',
    location: null,
    media_urls: null,
    event_date: '2026-10-30T00:00:00',
    event_end_date: null,
    event_time: '2026-10-30T18:00:00+00:00',
    require_dynamic_ticket: null,
  },
  tickets: [],
});

const FREE_ROW_NO_TICKETS = eventBookingRow.parse({
  ...EVENT_ROW,
  status: 'confirmed',
  payment_status: 'completed',
  total_amount: 0,
  tickets: [],
});

const ENTRY: CheckoutEntry = {
  userId: 'u1',
  kind: 'hotel',
  bookingId: ID,
  listingId: 'h1',
  title: 'Harbour Suites',
  createdAt: CREATED,
  total: 100000,
  pricing: { room_total: 100000, airport_fee: 0, breakfast_total: 0, discount_amount: 0 },
  summary: { checkIn: '2026-10-24', checkOut: '2026-10-27', guests: 2, roomName: 'Deluxe king' },
  guestEmail: 'ada.lovelace@example.com',
  payment: null,
  paymentEverStarted: false,
};

type Pay = ReturnType<typeof usePayment>;
let pay: Pay;

function setPayment(state: FlowState, over: Partial<Pay> = {}) {
  pay = {
    state,
    pay: jest.fn(),
    payWithWallet: jest.fn(),
    fromWallet: false,
    usedWallet: false,
    notice: null,
    repriced: false,
    retry: jest.fn(),
    checkAgain: jest.fn(),
    leave: jest.fn(),
    cancelNow: jest.fn(() => Promise.resolve<ReviewCancel>('cancelled')),
    willCancelOnLeave: true,
    holdEndsAt: null,
    canPay: true,
    providerPending: false,
    taken: false,
    unsure: false,
    entry: null,
    ...over,
  };
  mockPayment.mockImplementation(() => pay);
}

function setCharge(q: {
  data?: unknown;
  isPending?: boolean;
  isError?: boolean;
  fetchStatus?: 'fetching' | 'paused' | 'idle';
  failureCount?: number;
}) {
  mockCharge.mockReturnValue({
    isPending: false,
    isError: false,
    fetchStatus: 'idle',
    failureCount: 0,
    ...q,
  } as unknown as ReturnType<typeof useServiceCharge>);
}

const refetchRow = jest.fn(() => Promise.resolve());
function setRow(row: unknown, error = false) {
  mockBooking.mockImplementation(
    () =>
      ({
        row,
        fromWallet: null,
        savedAt: null,
        today: '2026-10-21',
        error,
        // A fresh function each render, as a changing identity must not restart timers.
        refetch: () => refetchRow(),
      }) as unknown as ReturnType<typeof useBooking>,
  );
}

const handlers = {
  onBack: jest.fn(),
  onAddMoney: jest.fn(),
  onBookings: jest.fn(),
  onStartAgain: jest.fn(),
  onViewTickets: jest.fn(),
  onViewBooking: jest.fn(),
  onCrossSell: jest.fn(),
  onTrip: jest.fn(),
  onDone: jest.fn(),
  onHelp: jest.fn(),
  onWallet: jest.fn(),
};

async function renderPay(
  kind: 'hotel' | 'apartment' | 'event',
  opts: { free?: boolean; fromSelect?: boolean } = {},
) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const tree = () => (
    <QueryClientProvider client={qc}>
      <PayScreen
        booking={{ kind, id: ID }}
        free={opts.free ?? false}
        fromSelect={opts.fromSelect ?? true}
        userId="u1"
        email="signed.in@example.com"
        {...handlers}
      />
    </QueryClientProvider>
  );
  const view = await render(tree());
  return () => view.rerender(tree());
}

function removeScreen(): Removal {
  const e = { preventDefault: jest.fn() };
  mockListeners.get('beforeRemove')?.(e);
  return e;
}

beforeEach(() => {
  jest.clearAllMocks();
  mockWay.mockReturnValue(WAY);
  mockListeners.clear();
  mockFlags.payments = true;
  mockListing.data = undefined;
  setCharge({
    data: { charge_type: 'percentage', charge_value: 2.5, enabled: true, label: null },
  });
  setRow(HOTEL_ROW);
  setPayment({ step: 'review' });
});

it('review shows the server total and a Pay label that includes the service charge', async () => {
  setPayment({ step: 'review' }, { entry: ENTRY });
  await renderPay('hotel');
  expect(screen.getByText('Room')).toBeTruthy();
  expect(screen.getByText('Service charge (estimate)')).toBeTruthy();
  expect(screen.getByText('₦2,500')).toBeTruthy();
  // On the card and under Price details: the same amount as on Pay.
  expect(screen.getByTestId('pay-stay-total')).toHaveTextContent('₦102,500');
  expect(screen.getAllByText('₦102,500')).toHaveLength(2);
  expect(screen.getByRole('button', { name: 'Pay ₦102,500' })).toBeTruthy();
  expect(screen.getByText(/Paystack’s secure page/)).toBeTruthy();
  expect(screen.getByText('Confirmation goes to ada.lovelace@example.com')).toBeTruthy();
  // The booking row's title and total go to the hook (entry written when none is cached).
  expect(mockPayment).toHaveBeenCalledWith('u1', 'hotel', ID, {
    createdAt: CREATED,
    email: 'signed.in@example.com',
    title: 'Harbour Suites',
    total: 100000,
    rowState: 'unpaid',
    fromSelect: true,
  });
  await fireEvent.press(screen.getByRole('button', { name: 'Pay ₦102,500' }));
  expect(pay.pay).toHaveBeenCalledTimes(1);
});

it('total-only layout without cached pricing', async () => {
  setCharge({ data: null });
  await renderPay('hotel');
  // Nothing to break down: the card carries the one amount.
  expect(screen.queryByTestId('price-details')).toBeNull();
  expect(screen.getByText('₦100,000')).toBeTruthy();
  expect(screen.queryByText('Room')).toBeNull();
  expect(screen.queryByText(/Service charge/)).toBeNull();
  expect(screen.getByRole('button', { name: 'Pay ₦100,000' })).toBeTruthy();
});

it('the hold line shows for a hotel', async () => {
  setPayment({ step: 'review' }, { holdEndsAt: Date.parse('2026-10-21T09:25:00Z') });
  await renderPay('hotel');
  expect(screen.getByText('We’re holding this for you until 10:25 am')).toBeTruthy();
});

it('no hold line for an event, even if the hook reports a hold end', async () => {
  setRow(EVENT_ROW);
  setPayment({ step: 'review' }, { holdEndsAt: Date.parse('2026-10-21T09:25:00Z') });
  await renderPay('event');
  expect(screen.queryByTestId('pay-hold')).toBeNull();
  expect(screen.getByText('Lagos Jazz Night')).toBeTruthy();
  expect(screen.getByText('Fri 30 Oct · 7:00 pm')).toBeTruthy();
});

it('Pay is off until the stay is payable', async () => {
  setPayment({ step: 'review' }, { canPay: false });
  await renderPay('hotel');
  expect(screen.getByRole('button', { name: 'Pay ₦102,500' })).toBeDisabled();
});

it('hold ended swaps Pay for Start again', async () => {
  setPayment({ step: 'holdEnded' });
  await renderPay('hotel');
  expect(screen.queryByTestId('pay-button')).toBeNull();
  expect(screen.getByText('We’re no longer holding these dates, Ada')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Start again' }));
  expect(handlers.onStartAgain).toHaveBeenCalledWith({
    kind: 'hotel',
    listingId: 'h1',
    roomTypeId: 'rt1',
  });
});

it.each([
  ['clearing', /still confirming a payment/],
  ['taken', /something doesn’t match/],
  ['unknown', /couldn’t check for an earlier payment/],
])('hold ended with an earlier payment %s: nobody is sent to book it twice', async (now, words) => {
  mockPaymentNow.mockResolvedValueOnce(now);
  setPayment({ step: 'holdEnded' });
  await renderPay('hotel');
  await fireEvent.press(screen.getByRole('button', { name: 'Start again' }));
  expect(screen.getByText(words)).toBeTruthy();
  expect(handlers.onStartAgain).not.toHaveBeenCalled();
  // Clear the next time: the same button goes on.
  await fireEvent.press(screen.getByRole('button', { name: 'Check again' }));
  expect(handlers.onStartAgain).toHaveBeenCalledTimes(1);
});

it('checking blocks back and has nothing to press', async () => {
  const back: { handler?: () => boolean | null | undefined } = {};
  const spy = jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_e, handler) => {
    back.handler = () => handler({ type: 'hardwareBackPress', timeStamp: 0 });
    return { remove: jest.fn() };
  });
  setPayment({
    step: 'checking',
    reference: 'r1',
    paymentStartedAt: 0,
    startedAt: 0,
    attempt: 0,
    nextDelayMs: 2000,
    verify: false,
  });
  await renderPay('hotel');
  expect(screen.getByText('We’re checking your payment, Ada')).toBeTruthy();
  expect(screen.getByText('This can take a few minutes')).toBeTruthy();
  expect(screen.queryAllByRole('button')).toHaveLength(0);
  expect(back.handler?.()).toBe(true);
  expect(removeScreen().preventDefault).toHaveBeenCalled();
  expect(pay.leave).not.toHaveBeenCalled();
  spy.mockRestore();
});

it('failed (Paystack’s final word) says you weren’t charged; Try again goes back to Review (V1)', async () => {
  setPayment({ step: 'failed', reference: 'r1' });
  await renderPay('hotel');
  expect(
    screen.getByText('You weren’t charged. You can try again or use another card.'),
  ).toBeTruthy();
  expect(mockCue).toHaveBeenCalledWith('error');
  await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
  expect(pay.retry).toHaveBeenCalledTimes(1);
  expect(pay.pay).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByText('Go to Bookings'));
  expect(handlers.onBookings).toHaveBeenCalledTimes(1);
});

it('an unconfirmed payment says it may take minutes; Check again or Go to Bookings (A1b)', async () => {
  setPayment({ step: 'unconfirmed', reference: 'r1', paymentStartedAt: 0 });
  await renderPay('hotel');
  expect(screen.getByText('We can’t confirm your payment yet, Ada')).toBeTruthy();
  expect(screen.getByText('A bank transfer or USSD can take a few minutes')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Check again' }));
  expect(pay.checkAgain).toHaveBeenCalledTimes(1);
  await fireEvent.press(screen.getByText('Go to Bookings'));
  expect(handlers.onBookings).toHaveBeenCalledTimes(1);
  expect(mockCue).not.toHaveBeenCalled();
});

it('still checking offers Check again', async () => {
  setPayment({ step: 'stillChecking', reference: 'r1', paymentStartedAt: 0 });
  await renderPay('hotel');
  expect(
    screen.getByText('If you paid, it’ll show in Bookings. Please don’t pay again yet.'),
  ).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Check again' }));
  expect(pay.checkAgain).toHaveBeenCalledTimes(1);
  expect(screen.getByText('Go to Bookings')).toBeTruthy();
});

it('a payment open elsewhere offers Check again', async () => {
  setPayment({ step: 'pendingElsewhere' });
  await renderPay('hotel');
  expect(screen.getByText('A payment for this booking is still open')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Check again' }));
  expect(pay.checkAgain).toHaveBeenCalledTimes(1);
});

it('an event Done is about going: the tickets, the day, and Show my tickets', async () => {
  setRow(EVENT_ROW);
  setPayment({ step: 'done', reference: 'r1' });
  await renderPay('event');
  expect(screen.getByText('You’re going, Ada!')).toBeTruthy();
  expect(screen.getByText('Lagos Jazz Night is in 9 days')).toBeTruthy();
  expect(
    screen.getByLabelText('Your tickets: VIP, Ticket 1 of 2; VIP, Ticket 2 of 2'),
  ).toBeTruthy();
  expect(mockCue).toHaveBeenCalledWith('success');
  // No place on this event: nothing to get directions to.
  expect(screen.queryByRole('button', { name: 'Directions' })).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Show my tickets' }));
  expect(handlers.onViewTickets).toHaveBeenCalledWith(ID);
  await fireEvent.press(screen.getByRole('button', { name: 'Close' }));
  expect(handlers.onDone).toHaveBeenCalledTimes(1);
});

it.each([
  ['Terra Kulture, Victoria Island', null, true],
  ['Online', null, false],
  ['Zoom', 'true', false],
])('Directions for an event at %s', async (location, isOnline, shown) => {
  setRow(
    eventBookingRow.parse({
      ...EVENT_ROW,
      payment_status: 'completed',
      listing: { ...EVENT_ROW.listing, location, is_online: isOnline },
    }),
  );
  await renderPay('event');
  expect(screen.queryByRole('button', { name: 'Directions' }) !== null).toBe(shown);
  if (!shown) return;
  await fireEvent.press(screen.getByRole('button', { name: 'Directions' }));
  expect(mockOpenMaps).toHaveBeenCalledWith(location);
});

it('a row that reads paid while Checking is Done, with its buttons and Back free (G4)', async () => {
  const back: { handler?: () => boolean | null | undefined } = {};
  const spy = jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_e, handler) => {
    back.handler = () => handler({ type: 'hardwareBackPress', timeStamp: 0 });
    return { remove: jest.fn() };
  });
  setRow(hotelBookingRow.parse({ ...HOTEL_ROW, payment_status: 'completed' }));
  setPayment({
    step: 'checking',
    reference: 'r1',
    paymentStartedAt: 0,
    startedAt: 0,
    attempt: 2,
    nextDelayMs: 5000,
    verify: false,
  });
  await renderPay('hotel');
  expect(screen.getByText('You’re booked')).toBeTruthy();
  expect(back.handler).toBeUndefined();
  expect(removeScreen().preventDefault).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole('button', { name: 'View booking' }));
  expect(handlers.onViewBooking).toHaveBeenCalledWith('hotel', ID);
  spy.mockRestore();
});

it('an event Done with no tickets yet says they are being prepared and reads the row again once, 5 s later (G5)', async () => {
  jest.useFakeTimers();
  try {
    setRow(FREE_ROW_NO_TICKETS);
    await renderPay('event', { free: true });
    expect(screen.getByText(/You’re going/)).toBeTruthy();
    expect(screen.getByTestId('booked-note')).toHaveTextContent(
      'Your tickets are being prepared — they’ll appear in Bookings shortly',
    );
    await act(async () => {
      await jest.advanceTimersByTimeAsync(4999);
    });
    expect(refetchRow).not.toHaveBeenCalled();
    await act(async () => {
      await jest.advanceTimersByTimeAsync(1);
    });
    expect(refetchRow).toHaveBeenCalledTimes(1);
    await act(async () => {
      await jest.advanceTimersByTimeAsync(30_000);
    });
    expect(refetchRow).toHaveBeenCalledTimes(1);
  } finally {
    jest.useRealTimers();
  }
});

it('an event Done with its tickets has no preparing line', async () => {
  setRow(
    eventBookingRow.parse({
      ...EVENT_ROW,
      status: 'confirmed',
      payment_status: 'completed',
      tickets: [{ id: 't1', ticket_type: 'VIP', ticket_index: 1, checked_in_at: null }],
    }),
  );
  await renderPay('event');
  expect(screen.getByText(/You’re going/)).toBeTruthy();
  expect(screen.queryByTestId('booked-note')).toBeNull();
});

it('done shows View booking for a hotel, to the guest email', async () => {
  setPayment({ step: 'done', reference: 'r1' }, { entry: ENTRY });
  await renderPay('hotel');
  expect(screen.getByText('Harbour Suites')).toBeTruthy();
  expect(screen.getByText('24–27 Oct · 3 nights')).toBeTruthy();
  expect(screen.getByText('Confirmation sent to a•••e@example.com')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'View booking' }));
  expect(handlers.onViewBooking).toHaveBeenCalledWith('hotel', ID);
});

it('a cancelled booking shows it was cancelled, with Go to Bookings and no Pay (A2b)', async () => {
  setRow(hotelBookingRow.parse({ ...HOTEL_ROW, booking_status: 'cancelled' }));
  await renderPay('hotel');
  expect(screen.getByText('This booking was cancelled')).toBeTruthy();
  // G2: a payment that landed after the cancel is refunded.
  expect(
    screen.getByText('If money left your account, it’ll be refunded. Check Bookings.'),
  ).toBeTruthy();
  expect(screen.queryByTestId('pay-button')).toBeNull();
  expect(mockPayment).toHaveBeenCalledWith(
    'u1',
    'hotel',
    ID,
    expect.objectContaining({ rowState: 'cancelled' }),
  );
  await fireEvent.press(screen.getByText('Go to Bookings'));
  expect(handlers.onBookings).toHaveBeenCalledTimes(1);
});

it('a row that already reads paid is Done, and the entry is dropped (A2b)', async () => {
  setRow(hotelBookingRow.parse({ ...HOTEL_ROW, payment_status: 'completed' }));
  await renderPay('hotel');
  expect(screen.getByText('You’re booked')).toBeTruthy();
  expect(screen.queryByTestId('pay-button')).toBeNull();
  expect(mockDrop).toHaveBeenCalledWith('u1', 'hotel', ID);
});

it('a payment Paystack still reports as clearing warns above Pay (V4)', async () => {
  setPayment({ step: 'review' }, { providerPending: true });
  await renderPay('hotel');
  expect(screen.getByText('Paying again now could charge you twice')).toBeTruthy();
  setPayment({ step: 'review' }, { providerPending: false });
  await renderPay('hotel');
  expect(screen.queryByTestId('pay-provider-pending')).toBeNull();
});

it('passes whether Review was reached from Select to the hook (A2a)', async () => {
  await renderPay('hotel', { fromSelect: false });
  expect(mockPayment).toHaveBeenCalledWith(
    'u1',
    'hotel',
    ID,
    expect.objectContaining({ fromSelect: false }),
  );
});

it('back from review calls leave', async () => {
  await renderPay('hotel');
  const e = removeScreen();
  expect(e.preventDefault).not.toHaveBeenCalled();
  expect(pay.leave).toHaveBeenCalledTimes(1);
});

it('Cancel booking spins while it checks and cancels, then leaves for Bookings saying so (G1)', async () => {
  let answer: (r: ReviewCancel) => void = () => undefined;
  setPayment(
    { step: 'review' },
    {
      cancelNow: jest.fn(
        () =>
          new Promise<ReviewCancel>((r) => {
            answer = r;
          }),
      ),
    },
  );
  await renderPay('hotel');
  await fireEvent.press(screen.getByText('Cancel this booking'));
  expect(pay.cancelNow).toHaveBeenCalledTimes(1);
  expect(screen.getByTestId('pay-cancel')).toBeDisabled();
  expect(screen.getByTestId('pay-button')).toBeDisabled();
  expect(handlers.onBookings).not.toHaveBeenCalled();
  // A second tap while it runs does nothing.
  await fireEvent.press(screen.getByTestId('pay-cancel'));
  expect(pay.cancelNow).toHaveBeenCalledTimes(1);
  await act(async () => {
    answer('cancelled');
    await Promise.resolve();
  });
  expect(handlers.onBookings).toHaveBeenCalledTimes(1);
  expect(handlers.onBack).not.toHaveBeenCalled();
  expect(sentNotice.messageFor('u1')).toBe('Booking cancelled');
  // The removal that follows never runs the silent leave-cancel as well.
  removeScreen();
  expect(pay.leave).not.toHaveBeenCalled();
  sentNotice.clear();
});

it.each<[ReviewCancel, string]>([
  ['paymentInProgress', 'This booking has a payment in progress, so it wasn’t cancelled.'],
  ['notDone', 'Couldn’t cancel — check your connection and try again'],
  ['refused', 'This booking can’t be cancelled now.'],
])('Cancel booking that ends %s stays on Review and says why (G1)', async (result, words) => {
  setPayment({ step: 'review' }, { cancelNow: jest.fn(() => Promise.resolve(result)) });
  await renderPay('hotel');
  await fireEvent.press(screen.getByText('Cancel this booking'));
  expect(await screen.findByTestId('pay-cancel-error')).toHaveTextContent(words);
  expect(handlers.onBookings).not.toHaveBeenCalled();
  expect(handlers.onBack).not.toHaveBeenCalled();
  // Back keeps the silent best-effort behaviour.
  removeScreen();
  expect(pay.leave).toHaveBeenCalledTimes(1);
});

it('a 503 start error reads try-again words, and Try again re-runs Pay', async () => {
  setPayment({
    step: 'startError',
    words: 'Couldn’t start payment. Try again',
    action: 'tryAgain',
  });
  await renderPay('hotel');
  expect(screen.getByText('Your payment didn’t start, Ada')).toBeTruthy();
  expect(
    screen.getByText('You weren’t charged just now, and your booking is still here.'),
  ).toBeTruthy();
  // Never read as a refusal, and what they chose stays on the page.
  expect(screen.getByTestId('pay-stay')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
  expect(pay.checkAgain).toHaveBeenCalledTimes(1);
});

it('a price that could not be confirmed offers Start again', async () => {
  setPayment({
    step: 'startError',
    words: 'This booking’s price couldn’t be confirmed. Start again',
    action: 'startAgain',
  });
  await renderPay('hotel');
  await fireEvent.press(screen.getByRole('button', { name: 'Start again' }));
  expect(handlers.onStartAgain).toHaveBeenCalledWith({
    kind: 'hotel',
    listingId: 'h1',
    roomTypeId: 'rt1',
  });
});

it('record_failed offers Check again, which re-runs Pay through check-status (W1)', async () => {
  setPayment({
    step: 'startError',
    words: 'Couldn’t start payment. Check again.',
    action: 'checkAgain',
  });
  await renderPay('hotel');
  await fireEvent.press(screen.getByRole('button', { name: 'Check again' }));
  expect(pay.checkAgain).toHaveBeenCalledTimes(1);
});

it('already paid has no retry button beside its words (W1)', async () => {
  setPayment({ step: 'startError', words: 'This booking is already paid.', action: 'paid' });
  await renderPay('hotel');
  expect(screen.getByText('This booking is already paid')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Check again' })).toBeNull();
});

it('an apartment discount reads as a minus line on Review (W3)', async () => {
  setRow(undefined, true);
  setCharge({ data: null });
  setPayment(
    { step: 'review' },
    {
      entry: {
        ...ENTRY,
        kind: 'apartment',
        total: 96000,
        pricing: { subtotal: 90000, discount_amount: 9000, caution_deposit: 15000, airport_fee: 0 },
      },
    },
  );
  await renderPay('apartment');
  expect(screen.getByText('Discount')).toBeTruthy();
  expect(screen.getByText('−₦9,000')).toBeTruthy();
  expect(screen.getByLabelText('Discount, minus 9,000 naira')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Pay ₦96,000' })).toBeTruthy();
});

it('a refusal has no button beside its words', async () => {
  setPayment({ step: 'startError', words: 'Booking not found', action: null });
  await renderPay('hotel');
  expect(screen.getByText('Booking not found')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Start again' })).toBeNull();
});

const FREE_ROW = eventBookingRow.parse({
  ...EVENT_ROW,
  status: 'confirmed',
  payment_status: 'completed',
  total_amount: 0,
});

it('free=1 shows Done once the row says paid, and never cancels on leaving', async () => {
  setRow(FREE_ROW);
  await renderPay('event', { free: true });
  expect(screen.getByText(/You’re going/)).toBeTruthy();
  expect(mockCue).toHaveBeenCalledWith('success');
  expect(mockDrop).toHaveBeenCalledWith('u1', 'event', ID);
  removeScreen();
  expect(pay.leave).not.toHaveBeenCalled();
});

it('free=1 waits for the row before saying anything', async () => {
  setRow(undefined);
  await renderPay('event', { free: true });
  expect(screen.queryByText(/You’re going/)).toBeNull();
  expect(screen.queryByTestId('pay-button')).toBeNull();
  expect(mockCue).not.toHaveBeenCalled();
  expect(mockDrop).not.toHaveBeenCalled();
});

it.each(['pending', 'failed'] as const)(
  'free=1 on a %s booking is reviewed, never booked',
  async (status) => {
    setRow(eventBookingRow.parse({ ...EVENT_ROW, payment_status: status }));
    await renderPay('event', { free: true });
    expect(screen.queryByText(/You’re going/)).toBeNull();
    expect(screen.getByTestId('pay-button')).toBeTruthy();
    expect(mockDrop).not.toHaveBeenCalled();
    expect(mockCue).not.toHaveBeenCalled();
  },
);

it('free=1 on a null payment status is reviewed, never booked', async () => {
  setRow(eventBookingRow.parse({ ...EVENT_ROW, payment_status: null }));
  await renderPay('event', { free: true });
  expect(screen.queryByText(/You’re going/)).toBeNull();
  expect(mockDrop).not.toHaveBeenCalled();
});

it('free=1 on a booking not on this account reads Booking not found', async () => {
  setRow(null);
  await renderPay('event', { free: true });
  expect(screen.getByText('Booking not found')).toBeTruthy();
  expect(screen.queryByText(/You’re going/)).toBeNull();
  expect(mockDrop).not.toHaveBeenCalled();
});

it('payments switched off keep the web hand-off in place of Pay', async () => {
  mockFlags.payments = false;
  await renderPay('hotel');
  expect(screen.queryByTestId('pay-button')).toBeNull();
  expect(screen.getByText('Finish paying on bookhushly.com')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Pay on bookhushly.com' }));
  expect(mockOpenWeb).toHaveBeenCalledWith('https://bookhushly.com/dashboard/customer');
});

it('payments switched off still show Checking and Check again', async () => {
  mockFlags.payments = false;
  setPayment({ step: 'stillChecking', reference: 'r1', paymentStartedAt: 0 });
  await renderPay('hotel');
  await fireEvent.press(screen.getByRole('button', { name: 'Check again' }));
  expect(pay.checkAgain).toHaveBeenCalledTimes(1);
});

it('payments switched on show Pay, not the hand-off', async () => {
  await renderPay('hotel');
  expect(screen.getByTestId('pay-button')).toBeTruthy();
  expect(screen.queryByText('Finish paying on bookhushly.com')).toBeNull();
});

it('nothing offers to cancel when leaving would not; Back is the way out', async () => {
  setPayment({ step: 'review' }, { willCancelOnLeave: false });
  await renderPay('hotel');
  expect(screen.queryByTestId('pay-cancel')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
  expect(handlers.onBack).toHaveBeenCalledTimes(1);
  expect(pay.leave).not.toHaveBeenCalled();
});

const JAZZ = {
  refund_policy: 'flexible',
  event_date: '2026-10-30T00:00:00',
  event_end_date: null,
  event_time: '18:00:00',
  ticket_packages: [{ name: 'VIP', price: 10000 }],
};

it('after a promo code, no price is called “each”: the event never had it', async () => {
  setRow(eventBookingRow.parse({ ...EVENT_ROW, total_amount: 18000 }));
  mockListing.data = JAZZ;
  await renderPay('event');
  expect(screen.getByText('2 VIP tickets')).toBeTruthy();
  expect(screen.queryByText(/each/)).toBeNull();
});

it('what comes back follows the policy they booked under, not the event’s new one', async () => {
  setRow(eventBookingRow.parse({ ...EVENT_ROW, refund_policy: 'non_refundable' }));
  mockListing.data = JAZZ;
  await renderPay('event');
  expect(screen.getByText('No refunds')).toBeTruthy();
  expect(screen.queryByText(/Full refund/)).toBeNull();
});

it('a failed check while money may be on its way warns, and offers only to check again', async () => {
  setPayment(
    { step: 'startError', words: 'Couldn’t start payment. Try again', action: 'tryAgain' },
    { providerPending: true },
  );
  await renderPay('hotel');
  expect(screen.getByText('Your earlier payment is still going through, Ada')).toBeTruthy();
  expect(screen.queryByText(/weren’t charged/)).toBeNull();
  expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Check again' }));
  expect(pay.checkAgain).toHaveBeenCalledTimes(1);
});

it.each([
  { step: 'unconfirmed' as const, reference: 'r', paymentStartedAt: 0 },
  { step: 'pendingElsewhere' as const },
  {
    step: 'startError' as const,
    words: 'Couldn’t start payment. Try again',
    action: 'tryAgain' as const,
  },
])('taken but not matched ($step): says who is checking it, and offers Nora', async (state) => {
  setPayment(state, { providerPending: true, taken: true });
  await renderPay('hotel');
  expect(screen.getByText('We’ve got your payment, but something doesn’t match')).toBeTruthy();
  expect(screen.getByText('Our team is checking it, so please don’t pay again.')).toBeTruthy();
  expect(screen.getByText('If you’re worried about your money')).toBeTruthy();
  expect(screen.queryByText(/still going through|weren’t charged/)).toBeNull();
});

it('taken but not matched, on Review: the row says it, unless the heading just did', async () => {
  setPayment({ step: 'review' }, { providerPending: true, taken: true });
  await renderPay('hotel');
  expect(screen.getByTestId('pay-provider-pending')).toBeTruthy();
  expect(screen.getByText('Our team is checking it, so please don’t pay again')).toBeTruthy();
  setPayment({ step: 'review' }, { providerPending: true, taken: true, notice: PAYMENT_TAKEN });
  await renderPay('hotel');
  expect(screen.getByText('Our team is checking it, so please don’t pay again.')).toBeTruthy();
  expect(screen.getByText('If you’re worried about your money')).toBeTruthy();
  expect(screen.queryByTestId('pay-provider-pending')).toBeNull();
});

it('taken but not matched, and the hold has ended: still offers Nora, and Bookings', async () => {
  setPayment({ step: 'holdEnded' }, { providerPending: true, taken: true });
  await renderPay('hotel');
  expect(screen.getByText(PAYMENT_TAKEN)).toBeTruthy();
  expect(screen.getByText('If you’re worried about your money')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Start again' })).toBeNull();
});

it('a hold that ended while money may be on its way leads to Bookings, not to paying again', async () => {
  setPayment({ step: 'holdEnded' }, { providerPending: true });
  await renderPay('hotel');
  expect(screen.queryByRole('button', { name: 'Start again' })).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Go to Bookings' }));
  expect(handlers.onBookings).toHaveBeenCalledTimes(1);
});

it('VoiceOver hears that the payment worked, and the button never scrolls away', async () => {
  const say = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation();
  setRow(EVENT_ROW);
  setPayment({ step: 'done', reference: 'r1' });
  await renderPay('event');
  expect(say).toHaveBeenCalledWith('You’re going, Ada! Lagos Jazz Night is in 9 days');
  expect(
    within(screen.getByTestId('booked-footer')).getByRole('button', { name: 'Show my tickets' }),
  ).toBeTruthy();
  say.mockRestore();
});

it('on a short screen, a new state scrolls its words into view', async () => {
  const size = jest
    .spyOn(Dimensions, 'get')
    .mockReturnValue({ width: 320, height: 568, scale: 2, fontScale: 1 });
  const scrollTo = jest.spyOn(ScrollView.prototype, 'scrollTo').mockImplementation();
  const tree = await renderPay('hotel');
  await fireEvent(screen.getByTestId('pay-review'), 'layout', {
    nativeEvent: { layout: { x: 0, y: 480, width: 320, height: 300 } },
  });
  expect(scrollTo).not.toHaveBeenCalled();
  setPayment({ step: 'failed', reference: 'r1' });
  await tree();
  expect(screen.getByTestId('pay-failed')).toBeTruthy();
  expect(scrollTo).toHaveBeenCalledWith(expect.objectContaining({ y: 288 }));
  scrollTo.mockRestore();
  size.mockRestore();
});

it('an event reads as its ticket: which tickets, what each cost, and what comes back', async () => {
  setRow(EVENT_ROW);
  setCharge({ data: null });
  mockListing.data = JAZZ;
  await renderPay('event');
  expect(screen.getByText('Nearly yours, Ada')).toBeTruthy();
  expect(screen.getByText('2 VIP tickets')).toBeTruthy();
  expect(screen.getByText('₦10,000 each')).toBeTruthy();
  expect(screen.getByText('Tickets go to signed.in@example.com')).toBeTruthy();
  expect(screen.getByText('Full refund until Thu 29 Oct, 6:00 pm')).toBeTruthy();
  expect(screen.queryByTestId('price-details')).toBeNull();
});

it('a payment still clearing says so in place of the plain wait, and Nora is a tap away', async () => {
  setPayment(
    { step: 'stillChecking', reference: 'r1', paymentStartedAt: 0 },
    { providerPending: true },
  );
  await renderPay('hotel');
  expect(screen.getByText('Your payment is still going through, Ada')).toBeTruthy();
  expect(screen.getByText('Paying again now could charge you twice.')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('pay-help'));
  expect(handlers.onHelp).toHaveBeenCalledTimes(1);
});

it('Pay waits while the service charge loads', async () => {
  setCharge({ isPending: true, fetchStatus: 'fetching' });
  await renderPay('hotel');
  expect(screen.getByTestId('pay-button')).toBeDisabled();
  expect(screen.queryByText('Checking the service charge…')).toBeNull();
});

it('offline, the paused charge read says why Pay waits', async () => {
  setCharge({ isPending: true, fetchStatus: 'paused' });
  await renderPay('hotel');
  expect(screen.getByText('Checking the service charge…')).toBeTruthy();
  expect(screen.getByTestId('pay-button')).toBeDisabled();
});

it('a charge read retrying after a failure says why Pay waits', async () => {
  setCharge({ isPending: true, fetchStatus: 'fetching', failureCount: 1 });
  await renderPay('hotel');
  expect(screen.getByText('Checking the service charge…')).toBeTruthy();
  expect(screen.getByTestId('pay-button')).toBeDisabled();
});

it('backing out while a free registration loads never cancels it', async () => {
  setRow(undefined);
  await renderPay('event', { free: true });
  removeScreen();
  expect(pay.leave).not.toHaveBeenCalled();
});

it('backing out after a free registration failed to load never cancels it', async () => {
  setRow(undefined, true);
  await renderPay('event', { free: true });
  expect(screen.getByText('Couldn’t load this booking')).toBeTruthy();
  removeScreen();
  expect(pay.leave).not.toHaveBeenCalled();
});

it('a failed service charge read shows the total with a note, and Pay works', async () => {
  setCharge({ isError: true });
  await renderPay('hotel');
  expect(screen.getByText('plus any service charge shown on Paystack')).toBeTruthy();
  const button = screen.getByRole('button', { name: 'Pay ₦100,000' });
  expect(button).toBeEnabled();
});

it('off-shape params read Booking not found', async () => {
  await render(
    <QueryClientProvider client={new QueryClient()}>
      <PayScreen
        booking={null}
        free={false}
        fromSelect={false}
        userId="u1"
        email=""
        {...handlers}
      />
    </QueryClientProvider>,
  );
  expect(screen.getByText('Booking not found')).toBeTruthy();
});

describe('signed out (a deep link to /pay)', () => {
  async function renderSignedOut() {
    await render(
      <QueryClientProvider client={new QueryClient()}>
        <PayScreen
          booking={{ kind: 'hotel', id: ID }}
          free={false}
          fromSelect={false}
          userId=""
          email=""
          signedOut
          {...handlers}
        />
      </QueryClientProvider>,
    );
  }

  beforeEach(() => {
    useSignInPrompt.setState({ reason: null, pendingSave: null });
  });

  it('asks for sign-in in the sheet and offers a Sign in action, never a skeleton', async () => {
    setRow(undefined);
    await renderSignedOut();
    expect(useSignInPrompt.getState().reason).toBe('book');
    expect(screen.getByText('Sign in to pay')).toBeTruthy();
    expect(screen.queryByLabelText('Loading')).toBeNull();
    useSignInPrompt.setState({ reason: null });
    await fireEvent.press(screen.getByRole('button', { name: 'Sign in' }));
    expect(useSignInPrompt.getState().reason).toBe('book');
  });
});

describe('the wallet', () => {
  const ENOUGH: WalletWay = {
    ...WAY,
    choice: {
      state: 'enough',
      label: 'Wallet, ₦110,500',
      line: 'You’ll have ₦8,000 left',
      shortBy: 0,
    },
    hasMoney: true,
  };
  const PAY = { action: 'pay', note: 'Paid straight away from your wallet', hello: null } as const;

  it('is offered beside the card, for exactly the total on screen', async () => {
    mockWay.mockReturnValue(ENOUGH);
    await renderPay('hotel');
    expect(mockWay).toHaveBeenLastCalledWith(
      'u1',
      { type: 'hotel', id: ID },
      { total: 102500, name: 'Ada', clearing: false, taken: false, unsure: false },
    );
    expect(screen.getByRole('radio', { name: /^Card, transfer, USSD and more/ })).toBeChecked();
    await fireEvent.press(screen.getByRole('radio', { name: /^Wallet, ₦110,500/ }));
    expect(ENOUGH.pick).toHaveBeenCalledWith('wallet');
    await fireEvent.press(screen.getByRole('button', { name: 'Pay ₦102,500' }));
    expect(pay.pay).toHaveBeenCalledTimes(1);
    expect(pay.payWithWallet).not.toHaveBeenCalled();
  });

  it('picked: Pay takes it from the wallet, and doesn’t mention Paystack', async () => {
    mockWay.mockReturnValue({ ...ENOUGH, picked: 'wallet', step: PAY });
    await renderPay('hotel');
    expect(screen.getByText('Paid straight away from your wallet')).toBeTruthy();
    expect(screen.queryByText(/You’ll pay on Paystack/)).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Pay ₦102,500' }));
    expect(pay.payWithWallet).toHaveBeenCalledWith(102500);
    expect(pay.pay).not.toHaveBeenCalled();
  });

  it('short: Add money, and nothing is paid', async () => {
    mockWay.mockReturnValue({
      ...ENOUGH,
      picked: 'wallet',
      step: {
        action: 'add',
        amount: 8000,
        shortBy: 8000,
        note: 'Add it, then come back here to pay',
        hello: null,
      },
    });
    await renderPay('hotel');
    expect(screen.queryByTestId('pay-button')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Add ₦8,000' }));
    expect(WAY.add).toHaveBeenCalledTimes(1);
    expect(handlers.onAddMoney).toHaveBeenCalledTimes(1);
    expect(pay.payWithWallet).not.toHaveBeenCalled();
  });

  it('back from adding: says so, and waits for the tap', async () => {
    const hello = {
      title: 'Your ₦8,000 is in your wallet, Ada',
      line: 'You can pay for your stay now.',
    };
    const back: WalletWay = {
      ...ENOUGH,
      picked: 'wallet',
      credited: 8000,
      step: { ...PAY, note: 'Nothing is paid until you tap Pay', hello },
    };
    mockWay.mockReturnValue({ ...back, updating: true });
    const again = await renderPay('hotel');
    expect(screen.queryByText(hello.title)).toBeNull();
    mockWay.mockReturnValue(back);
    await again();
    expect(screen.getByText(hello.title)).toBeTruthy();
    expect(screen.getByText('Nothing is paid until you tap Pay')).toBeTruthy();
    expect(pay.payWithWallet).not.toHaveBeenCalled();
  });

  it('the hold ended while they were adding', async () => {
    setPayment({ step: 'holdEnded' });
    mockWay.mockReturnValue({ ...WAY, credited: 8000 });
    await renderPay('hotel');
    expect(screen.getByText('Your ₦8,000 is in your wallet, Ada')).toBeTruthy();
    expect(screen.getByText(/hold has ended, so nothing was paid/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Start again' })).toBeTruthy();
  });

  it('says why they are back on the page', async () => {
    setPayment(
      { step: 'review' },
      { notice: 'The price has changed, so nothing was taken. Check it, then pay.' },
    );
    await renderPay('hotel');
    expect(screen.getByText('The price has changed, so nothing was taken')).toBeTruthy();
  });

  it('shows the new price, not the one this phone kept', async () => {
    setRow({ ...HOTEL_ROW, total_amount: 120000 });
    setPayment({ step: 'review' }, { entry: ENTRY, repriced: true });
    await renderPay('hotel');
    expect(screen.getByRole('button', { name: 'Pay ₦123,000' })).toBeTruthy();
  });

  it('a lost answer never says they weren’t charged', async () => {
    setPayment(
      {
        step: 'startError',
        words: 'We couldn’t tell if this was paid. Try again: you won’t be charged twice.',
        action: 'tryAgain',
      },
      { usedWallet: true },
    );
    await renderPay('hotel');
    expect(screen.getByText('We couldn’t tell if this was paid')).toBeTruthy();
    expect(screen.queryByText(/weren’t charged/)).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(pay.checkAgain).toHaveBeenCalledTimes(1);
  });

  it('sent back: where the money is, and the way there', async () => {
    setRow({ ...HOTEL_ROW, booking_status: 'cancelled' });
    setPayment({ step: 'refunded', pending: false }, { fromWallet: true });
    await renderPay('hotel');
    expect(
      screen.getByText('It was cancelled, and your money is back in your wallet.'),
    ).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'See my wallet' }));
    expect(handlers.onWallet).toHaveBeenCalledTimes(1);
  });

  it('being confirmed: never “you went to Paystack”', async () => {
    setPayment(
      { step: 'stillChecking', reference: 'W1', paymentStartedAt: 0 },
      { fromWallet: true },
    );
    await renderPay('hotel');
    expect(screen.getByText('You paid from your wallet')).toBeTruthy();
    expect(screen.queryByText(/Paystack/)).toBeNull();
  });
});

it('holds back what is under the heading until the wallet is read, for a moment at most', async () => {
  jest.useFakeTimers();
  try {
    mockWay.mockReturnValue({ ...WAY, settled: false });
    await renderPay('hotel');
    expect(screen.queryByTestId('pay-details')).toBeNull();
    expect(screen.getByTestId('pay-button')).toBeTruthy();
    await act(() => {
      jest.advanceTimersByTime(2500);
    });
    expect(screen.getByTestId('pay-details')).toBeTruthy();
  } finally {
    jest.useRealTimers();
  }
});

it('once shown, a later read of the wallet never takes it away again', async () => {
  const again = await renderPay('hotel');
  expect(screen.getByTestId('pay-details')).toBeTruthy();
  mockWay.mockReturnValue({ ...WAY, settled: false });
  await again();
  expect(screen.getByTestId('pay-details')).toBeTruthy();
});

it('a stay is a plain card: the place, the room, the dates and the total, never a ticket', async () => {
  await renderPay('hotel');
  expect(screen.queryByTestId('pay-ticket')).toBeNull();
  expect(screen.queryByTestId('event-stage-photo')).toBeNull();
  expect(screen.getByLabelText('Harbour Suites, Deluxe king, 3 nights, 2 guests')).toBeTruthy();
  expect(screen.getByLabelText('Check in, Sat 24 Oct')).toBeTruthy();
  expect(screen.getByLabelText('Check out, Tue 27 Oct')).toBeTruthy();
  expect(screen.getByText('Check your stay, then pay.')).toBeTruthy();
});

it('the card’s total waits for the service charge, as Pay does', async () => {
  setCharge({ isPending: true });
  await renderPay('hotel');
  expect(screen.queryByTestId('pay-stay-total')).toBeNull();
  expect(screen.getByLabelText('Total, loading')).toBeTruthy();
});

it('says what comes back from the terms the stay was booked under', async () => {
  setRow({ ...HOTEL_ROW, refund_policy: 'flexible', booked_check_in_time: '14:00:00' });
  await renderPay('hotel');
  expect(screen.getByText('Full refund until Fri 23 Oct, 2:00 pm')).toBeTruthy();
  expect(screen.getByText('After that, 50% back')).toBeTruthy();
});

it('no amount on Pay, and no total, until the service charge is known', async () => {
  setCharge({ isPending: true, fetchStatus: 'paused' });
  await renderPay('hotel');
  expect(screen.getByRole('button', { name: 'Pay' })).toBeDisabled();
  expect(screen.queryByLabelText(/^Total, \d/)).toBeNull();
});

it('says when the refund terms couldn’t be read, and reads them again', async () => {
  setRow(undefined, true);
  setPayment({ step: 'review' }, { entry: ENTRY });
  await renderPay('hotel');
  expect(screen.getByText('We couldn’t load the refund terms')).toBeTruthy();
  await fireEvent.press(screen.getByText('Try again'));
  expect(refetchRow).toHaveBeenCalledTimes(1);
});
