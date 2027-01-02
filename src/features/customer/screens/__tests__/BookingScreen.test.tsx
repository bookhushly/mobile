import { onlineManager } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { openBrowserAsync } from 'expo-web-browser';
import { Linking } from 'react-native';

import { fromEvent } from '@/features/customer/domain/myBookings';
import { checkoutStore, type CheckoutEntry } from '@/features/customer/offline/checkoutStore';
import { customerKeys } from '@/features/customer/hooks/customerKeys';
import { fetchCancelQuote } from '@/features/customer/api/bookingActionsApi';
import { fetchEventJoinLink } from '@/features/customer/api/eventJoinApi';
import { useBooking } from '@/features/customer/hooks/useBooking';
import type { WalletEntry } from '@/features/customer/offline/wallet';
import { sentNotice } from '@/features/customer/hooks/sentNotice';
import { BookingScreen } from '@/features/customer/screens/BookingScreen';
import { refreshColors } from '@/shared/ui';

import {
  ap,
  ev,
  ho,
  makeQueryClient,
  TODAY,
  wrapper,
} from '../../hooks/__tests__/customerTestUtils';

// Its own tests: hooks/__tests__/paymentNow. Here, what the page does with the answer.
const mockPaymentNow = jest.fn(() => Promise.resolve('clear'));
jest.mock('@/features/customer/hooks/paymentNow', () => ({
  paymentNow: () => mockPaymentNow(),
}));
jest.mock('@/features/customer/hooks/useBooking', () => ({ useBooking: jest.fn() }));
// Whose booking it is: only the name and email are read here.
jest.mock('@/features/customer/hooks/useProfile', () => ({
  useProfile: () => ({
    profile: {
      id: 'u1',
      name: 'Ada Obi',
      email: 'me@example.com',
      phone: null,
      state: null,
      address: null,
    },
    loading: false,
    error: false,
    refetch: () => Promise.resolve(),
  }),
}));
jest.mock('@/features/customer/api/bookingActionsApi', () => ({ fetchCancelQuote: jest.fn() }));
jest.mock('@/shared/api/instance', () => ({
  clock: { serverNow: () => Date.parse('2026-10-13T11:00:00Z') },
}));
// The section has its own tests (ui/__tests__/BookingActions*); here only where it sits.
jest.mock('@/features/customer/ui/BookingActions', () => {
  const { Text } = jest.requireActual<typeof import('react-native')>('react-native');
  const { createElement, Fragment } = jest.requireActual<typeof import('react')>('react');
  return {
    BookingActions: (p: {
      target: { kind: string };
      email: string;
      reviewRequest?: string;
      reviewInCard?: boolean;
      reviewTaps?: number;
      refundNote?: { title: string } | null;
    }) =>
      createElement(
        Fragment,
        null,
        createElement(
          Text,
          null,
          `manage ${p.target.kind} ${p.email}${p.reviewRequest === undefined ? '' : ` review ${p.reviewRequest}`}`,
          p.reviewInCard === true
            ? createElement(Text, null, `taps ${String(p.reviewTaps)}`)
            : null,
        ),
        p.refundNote ? createElement(Text, null, p.refundNote.title) : null,
      ),
  };
});
// Sharing is off on the server here: the tickets list has no send actions.
jest.mock('@/features/customer/api/ticketSharesApi', () => ({
  listShares: () => Promise.resolve({ ok: false, error: { kind: 'notFound' } }),
}));
jest.mock('expo-web-browser', () => ({
  openBrowserAsync: jest.fn(() => Promise.resolve({ type: 'opened' })),
}));
jest.mock('expo-router', () => ({ useIsFocused: () => true }));
// Web PR 272: the join link route.
jest.mock('@/features/customer/api/eventJoinApi', () => ({ fetchEventJoinLink: jest.fn() }));
// Off unless a test turns one on: the 4a/4b web hand-off tests run with payments off.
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
jest.mock('@/shared/platform/storage', () => {
  const m = new Map<string, string>();
  return {
    plainKv: {
      get: (k: string) => Promise.resolve(m.get(k) ?? null),
      set: (k: string, v: string) => {
        m.set(k, v);
        return Promise.resolve();
      },
      delete: (k: string) => {
        m.delete(k);
        return Promise.resolve();
      },
    },
  };
});

const mockBooking = jest.mocked(useBooking);
const ID = '0b6f1f4e-2c1a-4f6e-9a39-6f0e7d2b9c11';

function loaded(over: Partial<ReturnType<typeof useBooking>>) {
  const refetch = jest.fn(() => Promise.resolve());
  mockBooking.mockReturnValue({
    row: undefined,
    fromWallet: null,
    savedAt: null,
    today: TODAY,
    error: false,
    fresh: true,
    refetch,
    ...over,
  });
  return refetch;
}

const h = {
  onBack: jest.fn(),
  onShowTickets: jest.fn(),
  onShowCheckInCode: jest.fn(),
  onTransferred: jest.fn(),
  onSeeWallet: jest.fn(),
  onHelp: jest.fn(),
  onPay: jest.fn(),
  onBookAgain: jest.fn(),
};
async function show(kind: 'event' | 'hotel' | 'apartment') {
  const qc = makeQueryClient();
  await render(
    <BookingScreen userId="u1" email="me@example.com" booking={{ kind, id: ID }} {...h} />,
    { wrapper: wrapper(qc) },
  );
  // The tickets section asks whether sharing is on: let that answer land inside act, so no
  // assertion about Send runs before it.
  await waitFor(() => {
    expect(qc.getQueryState(customerKeys.shares('u1', 'outgoing'))?.status).not.toBe('pending');
  });
  // TanStack hands the answer to the section on a timer: let it re-render inside act.
  await act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));
}

let openURL: jest.SpyInstance;
beforeEach(async () => {
  jest.clearAllMocks();
  Object.assign(mockSwitches, { stays: false, events: false, payments: false });
  await checkoutStore.wipe();
  jest.mocked(fetchCancelQuote).mockResolvedValue({ ok: true, value: null });
  openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
});

it('event: date, venue to Maps, packages, tickets and Show tickets', async () => {
  loaded({
    row: ev({
      id: ID,
      ticket_details: { VIP: 2, Regular: 1 },
      seat_assignments: [{ seat: 'A12' }],
      tickets: [
        { id: 't1', ticket_type: 'VIP', ticket_index: 1, checked_in_at: null },
        { id: 't2', ticket_type: 'VIP', ticket_index: 2, checked_in_at: '2026-10-20T18:42:00Z' },
      ],
    }),
  });
  await show('event');
  expect(screen.getByRole('header', { name: 'Afrobeats night' })).toBeTruthy();
  expect(screen.getByText('Ada, you’re going to Afrobeats night')).toBeTruthy();
  expect(screen.getByLabelText('Date, Tue 20 Oct · 7:00 pm')).toBeTruthy();
  expect(screen.getByText('Eko Hotel, Lagos')).toBeTruthy();
  expect(
    screen.getByLabelText('Payment, ₦45,000, Paid, 2 × VIP, 1 × Regular · Booked on Thu 1 Oct'),
  ).toBeTruthy();
  expect(screen.getByLabelText('Ticket 1 · VIP, Seat A12, Valid')).toBeTruthy();
  expect(screen.getByLabelText('Ticket 2 · VIP, Admitted on Tue 20 Oct at 7:42 pm')).toBeTruthy();
  // Sharing is off on the server (404, settled above): no send on the unused ticket.
  expect(screen.queryByRole('button', { name: /to a friend/ })).toBeNull();
  // Spec E9: the Manage booking section replaces the 4a "use bookhushly.com" note.
  expect(screen.getByText('manage event me@example.com')).toBeTruthy();
  expect(screen.queryByText('To change or cancel, use bookhushly.com')).toBeNull();

  await fireEvent.press(screen.getByRole('button', { name: 'Directions' }));
  expect(openURL).toHaveBeenCalledWith('https://maps.apple.com/?q=Eko%20Hotel%2C%20Lagos');
  await fireEvent.press(screen.getByRole('button', { name: 'Show tickets' }));
  expect(h.onShowTickets).toHaveBeenCalledWith(ID);
});

it('event: tickets still being issued says so, with no Show tickets', async () => {
  loaded({ row: ev({ id: ID, tickets: [] }) });
  await show('event');
  expect(screen.getByText('Your tickets are being issued — pull to refresh')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Show tickets' })).toBeNull();
});

it('a hidden listing shows the kind word and still opens (C4)', async () => {
  loaded({ row: ev({ id: ID, listing: null, booking_date: '2026-10-20' }) });
  await show('event');
  // The kind word is the page title; the bar carries no second title (heading roles, 2026-12-24).
  expect(screen.getByRole('header', { name: 'Event' })).toBeTruthy();
  expect(screen.queryByRole('header', { name: 'Booking' })).toBeNull();
  expect(screen.getByText('Details aren’t available right now')).toBeTruthy();
  expect(screen.getByLabelText('Date, Tue 20 Oct · 10:00 am')).toBeTruthy();
  // Nowhere to send them, and nothing to open.
  expect(screen.queryByRole('button', { name: 'Directions' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'View event' })).toBeNull();
});

it('a pending booking points to the website to finish paying', async () => {
  loaded({ row: ev({ id: ID, payment_status: 'pending', status: 'pending' }) });
  await show('event');
  expect(screen.getByText('Finish paying on bookhushly.com')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Show tickets' })).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Pay on bookhushly.com' }));
  expect(openBrowserAsync).toHaveBeenCalledWith('https://bookhushly.com/dashboard/customer');
});

it('a hotel booking with no total says only paid or not (no call action either)', async () => {
  loaded({ row: ho({ id: ID, total_amount: null }) });
  await show('hotel');
  expect(screen.getByLabelText('Payment, Paid, Booked on Thu 1 Oct')).toBeTruthy();
  expect(screen.queryByText(/₦/)).toBeNull();
  expect(screen.queryByRole('button', { name: /call/i })).toBeNull();
});

it('hotel: dates with the hotel times, room type, guests, payment and the check-in code', async () => {
  loaded({ row: ho({ id: ID, children: 1 }) });
  await show('hotel');
  expect(screen.getByRole('header', { name: 'Harbour Suites' })).toBeTruthy();
  // Booking.com: check-in and check-out side by side, read as one.
  expect(
    screen.getByLabelText(
      'Check-in, Tue 13 Oct · from 2:00 pm. Check-out, Thu 15 Oct · by 12:00 pm',
    ),
  ).toBeTruthy();
  expect(screen.getByText('Today’s the day, Ada')).toBeTruthy();
  expect(screen.getByLabelText('Confirmed, today')).toBeTruthy();
  expect(screen.getByText('Deluxe')).toBeTruthy();
  expect(screen.getByLabelText('Three guests, 2 adults, 1 child')).toBeTruthy();
  expect(screen.getByLabelText('Payment, ₦45,000, Paid, Booked on Thu 1 Oct')).toBeTruthy();
  expect(screen.getByText('₦45,000')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Directions' }));
  expect(openURL).toHaveBeenCalledWith(
    'https://maps.apple.com/?q=Harbour%20Suites%2C%20Ikeja%2C%20Lagos',
  );
  await fireEvent.press(screen.getByRole('button', { name: 'Show check-in code' }));
  expect(h.onShowCheckInCode).toHaveBeenCalledWith(ID);
});

it('hotel: no check-in code once checked out', async () => {
  loaded({ row: ho({ id: ID, booking_status: 'checked_out' }) });
  await show('hotel');
  expect(screen.queryByRole('button', { name: 'Show check-in code' })).toBeNull();
});

it('apartment: area, address, dates and nights, times, guests and payment', async () => {
  loaded({
    row: ap({
      id: ID,
      booking_status: 'confirmed',
      payment_status: 'pending',
      check_in_date: '2026-10-20',
      check_out_date: '2026-10-22',
      apartment: {
        id: 'ap1',
        name: 'Lekki Loft',
        city: 'Lagos',
        state: 'Lagos',
        area: 'Lekki',
        address: '5 Admiralty Way',
        image_urls: null,
        check_in_time: '15:00',
        check_out_time: '11:00',
      },
    }),
  });
  await show('apartment');
  expect(screen.getByRole('header', { name: 'Lekki Loft' })).toBeTruthy();
  expect(screen.getByText('5 Admiralty Way, Lekki, Lagos')).toBeTruthy();
  // Not paid for yet: never "you're all set".
  expect(screen.getByText('Ada, you chose 2 nights at Lekki Loft')).toBeTruthy();
  expect(screen.getByLabelText('Not confirmed yet')).toBeTruthy();
  expect(
    screen.getByLabelText(
      'Check-in, Tue 20 Oct · from 3:00 pm. Check-out, Thu 22 Oct · by 11:00 am',
    ),
  ).toBeTruthy();
  expect(screen.getByLabelText('Two guests')).toBeTruthy();
  expect(screen.getByLabelText('Payment, ₦45,000, Not paid, Booked on Sun 20 Sep')).toBeTruthy();
  expect(screen.getByText('Finish paying on bookhushly.com')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Directions' }));
  expect(openURL).toHaveBeenCalledWith(
    'https://maps.apple.com/?q=Lekki%20Loft%2C%205%20Admiralty%20Way%2C%20Lekki%2C%20Lagos',
  );
});

it('a booking RLS does not return, or bad params, is not on your account', async () => {
  loaded({ row: null });
  await show('hotel');
  expect(screen.getByText('This booking isn’t on your account')).toBeTruthy();
  await render(<BookingScreen userId="u1" email="" booking={null} {...h} />);
  expect(screen.getByText('This booking isn’t on your account')).toBeTruthy();
});

it('offline, the saved copy shows with its tickets and a saved-data banner', async () => {
  const entry: WalletEntry = {
    ...fromEvent(ev({ id: ID }), TODAY),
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
  loaded({ fromWallet: entry, savedAt: Date.parse('2026-10-13T09:42:00Z') });
  await show('event');
  expect(
    screen.getByText('Showing saved details — last updated 10:42 am. Pull to refresh.'),
  ).toBeTruthy();
  expect(screen.getByTestId('booking-need-help')).toBeTruthy();
  expect(screen.getByLabelText('Ticket 1 · Regular, Valid')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Show tickets' }));
  expect(h.onShowTickets).toHaveBeenCalledWith(ID);
});

it('a failed load with nothing saved is an error with Try again, never "not yours"', async () => {
  const refetch = loaded({ error: true });
  await show('event');
  expect(screen.getByText('Couldn’t load this booking')).toBeTruthy();
  expect(screen.queryByText('This booking isn’t on your account')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
  expect(refetch).toHaveBeenCalledTimes(1);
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

it('pull to refresh on the details uses the theme colours', async () => {
  loaded({ row: ho({ id: ID }) });
  await show('hotel');
  const json = hostJson(screen.toJSON());
  expect(json).toContain(`"tintColor":"${refreshColors.tintColor}"`);
  expect(json).toContain(`"colors":${JSON.stringify(refreshColors.colors)}`);
  expect(json).toContain(`"progressBackgroundColor":"${refreshColors.progressBackgroundColor}"`);
});

it('just transferred away: "not found" is the transfer working, never "not yours" (fix 9)', async () => {
  sentNotice.set('u1', ID, 'b•••a@example.com');
  try {
    loaded({ row: null });
    await show('event');
    expect(screen.queryByText('This booking isn’t on your account')).toBeNull();
    // The booking's own frame, with its way back.
    expect(screen.getByRole('button', { name: 'Back' })).toBeTruthy();
  } finally {
    await act(() => {
      sentNotice.clear();
    });
  }
});

describe('pending payment (P21)', () => {
  // The mocked server clock reads 2026-10-13 11:00Z.
  const PENDING_EVENT = { id: ID, payment_status: 'pending', status: 'pending' } as const;
  const STORED: CheckoutEntry = {
    userId: 'u1',
    kind: 'event',
    bookingId: ID,
    listingId: 'l1',
    title: 'Afrobeats night',
    createdAt: '2026-10-13T10:50:00+00:00',
    total: 45000,
    pricing: null,
    summary: {},
    guestEmail: 'me@example.com',
    payment: { reference: 'ref1', paymentUrl: 'https://checkout.paystack.com/x', startedAt: 1 },
    paymentEverStarted: true,
  };

  it('pending event booking shows Pay now', async () => {
    mockSwitches.payments = true;
    loaded({ row: ev(PENDING_EVENT) });
    await show('event');
    await fireEvent.press(await screen.findByRole('button', { name: 'Pay now' }));
    expect(h.onPay).toHaveBeenCalledWith('event', ID);
    expect(screen.queryByText('Pay on bookhushly.com')).toBeNull();
    expect(openBrowserAsync).not.toHaveBeenCalled();
  });

  it('a pending stay inside its hold shows Pay now', async () => {
    mockSwitches.payments = true;
    loaded({
      row: ho({
        id: ID,
        payment_status: 'pending',
        booking_status: 'confirmed',
        created_at: '2026-10-13T10:50:00+00:00',
      }),
    });
    await show('hotel');
    await fireEvent.press(await screen.findByRole('button', { name: 'Pay now' }));
    expect(h.onPay).toHaveBeenCalledWith('hotel', ID);
  });

  it('stale pending stay shows hold ended', async () => {
    mockSwitches.payments = true;
    loaded({
      row: ho({
        id: ID,
        payment_status: 'pending',
        booking_status: 'confirmed',
        // 25 min after this is 10:35Z, before the clock's 11:00Z.
        created_at: '2026-10-13T10:10:00+00:00',
      }),
    });
    await show('hotel');
    expect(await screen.findByText('This hold has ended')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Pay now' })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Book again' }));
    await waitFor(() => {
      expect(h.onBookAgain).toHaveBeenCalledWith('hotel', 'ho1');
    });
  });

  it.each([
    ['paid', /got your payment and are confirming/, 1],
    ['clearing', /still confirming a payment for this booking/, 0],
    ['taken', /team/, 0],
    ['unknown', /couldn’t check for an earlier payment/, 0],
  ])('a payment that reads %s never leads to booking twice', async (now, words, reads) => {
    mockSwitches.payments = true;
    mockPaymentNow.mockResolvedValueOnce(now);
    const refetch = loaded({
      row: ho({
        id: ID,
        payment_status: 'pending',
        booking_status: 'confirmed',
        created_at: '2026-10-13T10:10:00+00:00',
      }),
    });
    await show('hotel');
    await fireEvent.press(await screen.findByRole('button', { name: 'Book again' }));
    expect(await screen.findByText(words)).toBeTruthy();
    expect(refetch).toHaveBeenCalledTimes(reads);
    expect(h.onBookAgain).not.toHaveBeenCalled();
    // Once it's clear, the same button takes them there.
    await fireEvent.press(screen.getByRole('button', { name: 'Check again' }));
    await waitFor(() => {
      expect(h.onBookAgain).toHaveBeenCalledWith('hotel', 'ho1');
    });
  });

  it('a stale stay whose listing is hidden has no Book again', async () => {
    mockSwitches.payments = true;
    loaded({
      row: ho({
        id: ID,
        payment_status: 'pending',
        booking_status: 'confirmed',
        created_at: '2026-10-13T10:10:00+00:00',
        hotel: null,
      }),
    });
    await show('hotel');
    expect(await screen.findByText('This hold has ended')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Book again' })).toBeNull();
  });

  it('booking with a stored payment shows Checking your payment', async () => {
    mockSwitches.payments = true;
    await checkoutStore.put(STORED);
    loaded({ row: ev(PENDING_EVENT) });
    await show('event');
    expect(await screen.findByText('Checking your payment…')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Pay now' })).toBeNull();
    expect(screen.queryByText('Pay on bookhushly.com')).toBeNull();
  });

  it('a stay past its hold with a payment left open is never stuck on "Checking"', async () => {
    mockSwitches.payments = true;
    await checkoutStore.put({ ...STORED, kind: 'hotel' });
    loaded({
      row: ho({
        id: ID,
        payment_status: 'pending',
        booking_status: 'confirmed',
        created_at: '2026-10-13T10:10:00+00:00',
      }),
    });
    await show('hotel');
    expect(await screen.findByText('Checking your payment…')).toBeTruthy();
    mockPaymentNow.mockResolvedValueOnce('clearing');
    await fireEvent.press(screen.getByRole('button', { name: 'Check again' }));
    expect(await screen.findByText(/still confirming a payment/)).toBeTruthy();
    // Nothing is on its way after all: the hold has ended, and they may book again.
    await fireEvent.press(screen.getByRole('button', { name: 'Check again' }));
    expect(await screen.findByText('This hold has ended')).toBeTruthy();
    expect(h.onBookAgain).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Book again' })).toBeTruthy();
    await checkoutStore.drop('u1', 'hotel', ID);
  });

  it('a saved copy with a stored payment shows Checking your payment', async () => {
    mockSwitches.payments = true;
    await checkoutStore.put(STORED);
    loaded({ fromWallet: { ...fromEvent(ev(PENDING_EVENT), TODAY) }, error: true });
    await show('event');
    expect(await screen.findByText('Checking your payment…')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Pay now' })).toBeNull();
  });

  it('a saved pending copy never offers Pay now (its flag may be stale)', async () => {
    mockSwitches.payments = true;
    loaded({ fromWallet: { ...fromEvent(ev(PENDING_EVENT), TODAY) }, error: true });
    await show('event');
    expect(await screen.findByRole('button', { name: 'Pay on bookhushly.com' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Pay now' })).toBeNull();
  });
});

it('every booking ends with a quiet "Need help?" row that opens Nora', async () => {
  loaded({ row: ap() });
  await show('apartment');
  await fireEvent.press(screen.getByTestId('booking-need-help'));
  expect(h.onHelp).toHaveBeenCalledTimes(1);
});

// Web PR 272: an online event's join link, only on my own paid booking, only when the server gives one.
describe('join online event', () => {
  const mockJoin = jest.mocked(fetchEventJoinLink);
  const online = (over: Parameters<typeof ev>[0] = {}) => {
    const base = ev({ id: ID });
    return ev({
      id: ID,
      ...over,
      listing: base.listing === null ? null : { ...base.listing, is_online: 'true' },
    });
  };

  it('a paid online event with a link: Join online event opens it, Show tickets steps back', async () => {
    mockJoin.mockResolvedValue({ ok: true, value: 'https://zoom.us/j/123' });
    loaded({ row: online() });
    await show('event');
    const join = await screen.findByRole('button', { name: 'Join online event' });
    expect(join.props.accessibilityHint).toBe('Opens in another app');
    expect(mockJoin).toHaveBeenCalledWith(undefined, ID, expect.anything());
    await fireEvent.press(join);
    // Coordinator ruling 2026-12-21: handed to the OS, so Zoom, Meet or Teams opens in its own app.
    expect(openURL).toHaveBeenCalledWith('https://zoom.us/j/123');
    expect(openBrowserAsync).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Show tickets' })).toBeTruthy();
  });

  it('no link from the server: nothing extra is said', async () => {
    mockJoin.mockResolvedValue({ ok: true, value: null });
    loaded({ row: online() });
    await show('event');
    await waitFor(() => {
      expect(mockJoin).toHaveBeenCalled();
    });
    expect(screen.queryByRole('button', { name: 'Join online event' })).toBeNull();
    expect(screen.queryByTestId('join-pending')).toBeNull();
    expect(screen.queryByText(/online|link/i)).toBeNull();
  });

  // Review round 1: a failed read is never "no link".
  it('a failed read says so, with Try again, never silence', async () => {
    mockJoin.mockResolvedValue({ ok: false, error: { kind: 'network' } });
    loaded({ row: online() });
    await show('event');
    expect(await screen.findByText('Couldn’t load your join link.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Join online event' })).toBeNull();
    mockJoin.mockResolvedValue({ ok: true, value: 'https://zoom.us/j/123' });
    await fireEvent.press(screen.getByRole('link', { name: 'Try again' }));
    expect(await screen.findByRole('button', { name: 'Join online event' })).toBeTruthy();
    expect(screen.queryByText('Couldn’t load your join link.')).toBeNull();
  });

  // Re-review: offline, TanStack pauses the read rather than failing it.
  it('offline, the paused read shows the failure and Show tickets is primary again', async () => {
    onlineManager.setOnline(false);
    try {
      mockJoin.mockResolvedValue({ ok: true, value: 'https://zoom.us/j/123' });
      loaded({ row: online() });
      // Not show(): it waits on the sharing read, which also pauses offline.
      await render(
        <BookingScreen
          userId="u1"
          email="me@example.com"
          booking={{ kind: 'event', id: ID }}
          {...h}
        />,
        { wrapper: wrapper(makeQueryClient()) },
      );
      expect(await screen.findByText('Couldn’t load your join link.')).toBeTruthy();
      expect(screen.queryByTestId('join-pending')).toBeNull();
      expect(mockJoin).not.toHaveBeenCalled();
    } finally {
      onlineManager.setOnline(true);
    }
  });

  it('while the link loads, its place is held above Show tickets', async () => {
    mockJoin.mockReturnValue(new Promise(() => undefined));
    loaded({ row: online() });
    await show('event');
    expect(screen.getByTestId('join-pending')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Show tickets' })).toBeTruthy();
    expect(screen.queryByText('Couldn’t load your join link.')).toBeNull();
  });

  it('never asked for an in-person or unpaid event', async () => {
    loaded({ row: ev({ id: ID }) });
    await show('event');
    loaded({ row: online({ status: 'pending', payment_status: 'pending' }) });
    await show('event');
    expect(mockJoin).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Join online event' })).toBeNull();
  });
});

it('from a review request: asks for the form only once the booking is fresh', async () => {
  const view = () => (
    <BookingScreen
      userId="u1"
      email="me@example.com"
      booking={{ kind: 'hotel', id: ID }}
      openReview
      {...h}
    />
  );
  loaded({ row: ho({ id: ID }), fresh: false });
  const r = await render(view(), { wrapper: wrapper(makeQueryClient()) });
  expect(screen.getByText('manage hotel me@example.com review waiting')).toBeTruthy();
  loaded({ row: ho({ id: ID }) });
  await r.rerender(view());
  expect(screen.getByText('manage hotel me@example.com review ready')).toBeTruthy();
});

describe('the page changes with the stay (Booking details A)', () => {
  const PHOTO = 'https://res.cloudinary.com/x/room';
  const later = { id: ID, check_in_date: '2026-11-11', check_out_date: '2026-11-18' };

  it('before: the refund deadline from the server, and View hotel', async () => {
    jest.mocked(fetchCancelQuote).mockResolvedValue({
      ok: true,
      value: {
        paid: 45000,
        refund: 45000,
        policy: 'first_night_24h',
        fullRefundUntil: '2026-11-10T13:00:00.000Z',
      },
    });
    loaded({ row: ho(later) });
    await show('hotel');
    expect(screen.getByText('Ada, you’re spending 7 nights at Harbour Suites')).toBeTruthy();
    expect(screen.getByLabelText('Confirmed, in 29 days')).toBeTruthy();
    expect(await screen.findByText('Full refund until Tue 10 Nov, 2:00 pm')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'View hotel' }));
    expect(h.onBookAgain).toHaveBeenCalledWith('hotel', 'ho1');
  });

  it('a refund line that couldn’t be read says the amount comes first, never an error', async () => {
    jest.mocked(fetchCancelQuote).mockResolvedValue({ ok: false, error: { kind: 'network' } });
    loaded({ row: ho(later) });
    await show('hotel');
    expect(screen.getByText('You’ll see what you get back before you cancel')).toBeTruthy();
  });

  it('loads in the page’s own shape', async () => {
    loaded({});
    await show('hotel');
    expect(screen.getByTestId('booking-loading')).toBeTruthy();
  });

  it('a photo that won’t load leaves the page as if it had none', async () => {
    const { hotel } = ho();
    if (hotel === null) throw new Error('the fixture has a hotel');
    const row = ho({ ...later, hotel: { ...hotel, image_urls: [`${PHOTO}1.jpg`] } });
    loaded({ row });
    await show('hotel');
    await fireEvent(screen.getByTestId('booking-photo'), 'error', { nativeEvent: {} });
    expect(screen.queryByTestId('booking-photo')).toBeNull();
    expect(screen.getByRole('header', { name: 'Harbour Suites' })).toBeTruthy();
  });

  it('part of the money back: the status and the payment say so', async () => {
    loaded({
      row: ho({
        ...later,
        booking_status: 'cancelled',
        payment_status: 'refunded',
        refund_amount: 9000,
      }),
    });
    await show('hotel');
    expect(screen.getByLabelText('Cancelled, partly refunded')).toBeTruthy();
    expect(screen.getByText('₦9,000 refunded')).toBeTruthy();
  });

  it('after the deadline: what comes back now, from the same answer that names the old deadline', async () => {
    const past = { paid: 45000, policy: 'flexible', fullRefundUntil: '2026-10-12T13:00:00.000Z' };
    jest
      .mocked(fetchCancelQuote)
      .mockResolvedValue({ ok: true, value: { ...past, refund: 22500 } });
    loaded({ row: ho(later) });
    await show('hotel');
    expect(await screen.findByText('You’d get ₦22,500 back if you cancel now')).toBeTruthy();
  });

  it('an answer from before the deadline never promises the full amount after it', async () => {
    const past = { paid: 45000, policy: 'flexible', fullRefundUntil: '2026-10-12T13:00:00.000Z' };
    jest
      .mocked(fetchCancelQuote)
      .mockResolvedValue({ ok: true, value: { ...past, refund: 45000 } });
    loaded({ row: ho(later) });
    await show('hotel');
    expect(await screen.findByText('You’ll see what you get back before you cancel')).toBeTruthy();
  });

  it('never asks for a refund line when nothing can be cancelled', async () => {
    loaded({ row: ho({ id: ID }) });
    await show('hotel');
    expect(fetchCancelQuote).not.toHaveBeenCalled();
  });

  it('several room photos slide; one is a plain photo; none is just the name', async () => {
    const room = (image_urls: string[] | null) =>
      ho({ ...later, room_type: { id: 'rt1', name: 'Deluxe', image_urls } });
    const layout = { nativeEvent: { layout: { x: 0, y: 0, width: 358, height: 0 } } };
    loaded({ row: room([`${PHOTO}1.jpg`, `${PHOTO}2.jpg`, 'http://insecure.example/3.jpg']) });
    await show('hotel');
    await fireEvent(screen.getByTestId('room-photos'), 'layout', layout);
    expect(screen.getByLabelText('Deluxe, photo 1 of 2')).toBeTruthy();
    expect(screen.getByLabelText('Deluxe, photo 2 of 2')).toBeTruthy();
    loaded({ row: room([`${PHOTO}1.jpg`]) });
    await show('hotel');
    await fireEvent(screen.getByTestId('room-photos'), 'layout', layout);
    expect(screen.getByLabelText('Deluxe, photo')).toBeTruthy();
    loaded({ row: room(null) });
    await show('hotel');
    expect(screen.queryByTestId('room-photos')).toBeNull();
    expect(screen.getByText('Deluxe')).toBeTruthy();
  });

  it('after: asks for the review from the card, and offers to book again', async () => {
    loaded({
      row: ho({
        id: ID,
        booking_status: 'checked_out',
        check_in_date: '2026-10-08',
        check_out_date: '2026-10-11',
      }),
    });
    await show('hotel');
    expect(screen.getByText('How was your stay, Ada?')).toBeTruthy();
    expect(screen.getByText('taps 0')).toBeTruthy();
    await fireEvent.press(await screen.findByRole('button', { name: 'Write a review' }));
    expect(screen.getByText('taps 1')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Book it again' }));
    expect(h.onBookAgain).toHaveBeenCalledWith('hotel', 'ho1');
  });

  it('checked in: which night it is, and Nora one tap away', async () => {
    loaded({
      row: ho({
        ...later,
        booking_status: 'checked_in',
        check_in_date: '2026-10-11',
        check_out_date: '2026-10-18',
      }),
    });
    await show('hotel');
    expect(screen.getByText('Night 3 of 7')).toBeTruthy();
    await fireEvent.press(
      within(screen.getByTestId('booking-moment')).getByRole('button', { name: 'Chat with Nora' }),
    );
    expect(h.onHelp).toHaveBeenCalledTimes(1);
  });

  it('offline during a stay, both ways to get help are a phone call', async () => {
    onlineManager.setOnline(false);
    const call = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    loaded({
      row: ho({
        ...later,
        booking_status: 'checked_in',
        check_in_date: '2026-10-11',
        check_out_date: '2026-10-18',
      }),
    });
    await show('hotel');
    expect(screen.queryByText('Chat with Nora')).toBeNull();
    await fireEvent.press(
      within(screen.getByTestId('booking-moment')).getByRole('button', { name: 'Call support' }),
    );
    expect(call).toHaveBeenCalledWith('tel:02013309098');
    expect(
      within(screen.getByTestId('booking-need-help')).getByText('Call 0201 330 9098'),
    ).toBeTruthy();
    call.mockRestore();
    onlineManager.setOnline(true);
  });

  it('cancelled with the money back: says both, and no "all set"', async () => {
    loaded({
      row: ho({
        ...later,
        booking_status: 'cancelled',
        payment_status: 'refunded',
        refund_amount: 45000,
        total_amount: 45000,
      }),
    });
    await show('hotel');
    expect(screen.getByLabelText('Cancelled, refunded')).toBeTruthy();
    expect(screen.getByText('This booking was cancelled')).toBeTruthy();
    expect(screen.queryByText(/all set/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Directions' })).toBeNull();
  });
});
