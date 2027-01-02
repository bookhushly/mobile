import { QueryClient } from '@tanstack/react-query';
import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
  within,
} from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import {
  cancelBooking,
  fetchCancelQuote,
  requestRefund,
} from '@/features/customer/api/bookingActionsApi';
import { checkPayment, verifyPayment } from '@/features/customer/api/checkoutApi';
import {
  CANT_LAND_AFTER_MS,
  walletTries,
  walletTryKey,
} from '@/features/customer/hooks/walletTries';
import { unsettled } from '@/features/customer/hooks/unsettled';
import { BookingActions, REVIEW_WAIT_MS } from '@/features/customer/ui/BookingActions';
import type { ApiError } from '@/shared/lib/errors';
import type { memoryKv } from '@/shared/lib/kv';
import { err, ok } from '@/shared/lib/result';
import { useCountSheet } from '@/shared/ui';
import { SHEET_GONE_MS } from '@/shared/ui/openSheets';

import {
  ap,
  ev,
  ho,
  makeQueryClient,
  USER,
  wrapper,
} from '../../hooks/__tests__/customerTestUtils';
import { pastEvent, rowNames, showActions, type DbMock } from './actionsKit';

jest.mock('@/shared/api/instance', () => ({
  api: {},
  clock: { serverNow: () => Date.parse('2026-10-13T11:00:00Z') },
}));
jest.mock('@/features/customer/api/bookingActionsApi', () => ({
  cancelBooking: jest.fn(),
  fetchCancelQuote: jest.fn(() => Promise.resolve({ ok: true, value: null })),
  requestRefund: jest.fn(),
  transferTickets: jest.fn(),
}));
jest.mock('@/features/customer/api/checkoutApi', () => ({
  checkPayment: jest.fn(),
  verifyPayment: jest.fn(),
}));
jest.mock('@/features/customer/api/reviewsApi', () => ({ postReview: jest.fn() }));
jest.mock('@/features/customer/api/customerDb', () => ({
  customerDb: { event: jest.fn(), hotel: jest.fn(), apartment: jest.fn() },
}));
jest.mock('@/features/customer/offline/wallet', () => ({ wallet: { drop: jest.fn() } }));
jest.mock('@/shared/platform/storage', () => ({
  plainKv: jest.requireActual<typeof import('@/shared/lib/kv')>('@/shared/lib/kv').memoryKv(),
}));
jest.mock('@/shared/supabase/client', () => ({
  supabase: {
    auth: {
      getSession: () => Promise.resolve({ data: { session: { user: { id: 'u1' } } } }),
    },
  },
}));

const cancelMock = jest.mocked(cancelBooking);
const refundMock = jest.mocked(requestRefund);
const quoteMock = jest.mocked(fetchCancelQuote);
const db = jest.requireMock<{ customerDb: DbMock }>(
  '@/features/customer/api/customerDb',
).customerDb;
const checkMock = jest.mocked(checkPayment);
const verifyMock = jest.mocked(verifyPayment);
const noPayment = ok({ hasPaid: false as const, hasPending: false as const });
const timeout = err<ApiError>({ kind: 'timeout' });

// The marks (reviewed, refund requested) live in this in-memory store: empty it per test, or a
// mark written late by one test shows up in the next.
const mockKv = jest.requireMock<{ plainKv: ReturnType<typeof memoryKv> }>(
  '@/shared/platform/storage',
).plainKv;

beforeEach(async () => {
  for (const k of Object.keys(mockKv.dump())) await mockKv.delete(k);
  jest.clearAllMocks();
  unsettled.clearAll();
  walletTries.reset();
  checkMock.mockResolvedValue(noPayment);
  // The web release before refund policies: no quote, every cancel is a full refund.
  quoteMock.mockResolvedValue(ok(null));
});

const futureHotel = { check_in_date: '2026-10-20', check_out_date: '2026-10-22' };

async function tapCancel() {
  await fireEvent.press(screen.getByRole('button', { name: 'Cancel booking' }));
}
/** Opens the sheet and waits for the refund (an unpaid booking: the check), as a person has to. */
async function openCancel() {
  await tapCancel();
  await waitFor(() => {
    expect(screen.queryByText(/^(Working out your refund|Checking your booking)…$/)).toBeNull();
  });
}
async function confirmCancel() {
  await fireEvent.press(
    within(screen.getByTestId('cancel-sheet')).getByRole('button', { name: 'Cancel booking' }),
  );
}

describe('Manage booking: tickets sent to friends', () => {
  const T = { ticket_type: 'Regular', checked_in_at: null };
  const mine = { id: 'a', ticket_index: 1, holder: 'me' as const, ...T };
  const PENDING =
    'Some tickets are with friends or waiting to be accepted, so this booking can’t be changed. Cancel the send to change it.';
  const SENT = 'Some tickets on this booking belong to friends now, so it can’t be changed.';

  it('a ticket waiting to be accepted: the line says to cancel the send', async () => {
    const r = await showActions({
      kind: 'event',
      row: ev({ tickets: [mine, { id: 'b', ticket_index: 2, ...T, pending_to: 'f@x.com' }] }),
    });
    expect(screen.getByText(PENDING)).toBeTruthy();
    expect(screen.queryByText(SENT)).toBeNull();
    expect(rowNames()).toEqual([]);
    await r.unmount();
  });

  it('only accepted ones: the line says they belong to friends now', async () => {
    const r = await showActions({
      kind: 'event',
      row: ev({ tickets: [mine, { id: 'b', ticket_index: 2, ...T, shared_to: 'f@x.com' }] }),
    });
    expect(screen.getByText(SENT)).toBeTruthy();
    expect(screen.queryByText(PENDING)).toBeNull();
    await r.unmount();
  });

  it('every ticket mine: no line, the actions are there', async () => {
    const r = await showActions({ kind: 'event', row: ev({ tickets: [mine] }) });
    expect(screen.queryByText(PENDING)).toBeNull();
    expect(screen.queryByText(SENT)).toBeNull();
    expect(rowNames()).toEqual(['Transfer tickets', 'Ask for a refund', 'Cancel booking']);
    await r.unmount();
  });
});

describe('Manage booking', () => {
  it('lists only the allowed actions, Cancel last', async () => {
    const r = await showActions({ kind: 'event', row: ev() });
    expect(rowNames()).toEqual(['Transfer tickets', 'Ask for a refund', 'Cancel booking']);
    await r.unmount();
  });

  it('a past event offers only a review; a stay checked in today offers nothing', async () => {
    const r = await showActions({
      kind: 'event',
      row: pastEvent(),
    });
    expect(rowNames()).toEqual(['Write a review']);
    await r.unmount();
    const h = await showActions({ kind: 'hotel', row: ho() });
    expect(screen.queryByTestId('manage-booking')).toBeNull();
    await h.unmount();
  });
});

describe('Cancel sheet', () => {
  it.each([
    [
      'an unpaid event',
      { kind: 'event', row: ev({ status: 'pending', payment_status: 'pending' }) },
      'You haven’t paid, so nothing is charged.',
    ],
    ['a paid hotel', { kind: 'hotel', row: ho(futureHotel) }, 'You’ll get a full refund.'],
    [
      'a paid apartment',
      { kind: 'apartment', row: ap({ ...futureHotel, booking_status: 'confirmed' }) },
      'We’ll refund you if the payment can be reversed.',
    ],
  ] as const)('%s shows its money line', async (_name, target, line) => {
    const r = await showActions(target);
    await openCancel();
    expect(screen.getByText(line)).toBeTruthy();
    expect(screen.getByText('This can’t be undone.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Keep booking' })).toBeTruthy();
    await r.unmount();
  });

  it('done: the server’s refund answer in words', async () => {
    cancelMock.mockResolvedValue(ok({ refunded: true, refundTo: 'wallet', refundAmount: 300000 }));
    const r = await showActions({ kind: 'hotel', row: ho(futureHotel) });
    await openCancel();
    await confirmCancel();
    expect(await screen.findByText('Booking cancelled')).toBeTruthy();
    expect(screen.getByText('₦300,000 has been added to your Bookhushly wallet.')).toBeTruthy();
    expect(screen.queryByText(/payment method/)).toBeNull();
    await r.unmount();
  });

  it('a refusal reads in words, with no way to re-send', async () => {
    cancelMock.mockResolvedValue(err({ kind: 'conflict', code: 'event_passed' }));
    const r = await showActions({ kind: 'event', row: ev() });
    await openCancel();
    await confirmCancel();
    expect(
      await screen.findByText('This event has already started, so it can’t be cancelled.'),
    ).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Back to booking' })).toBeTruthy();
    await r.unmount();
  });

  it('a lost answer, then a re-read showing cancelled: "Booking cancelled", no refund words', async () => {
    cancelMock.mockResolvedValue(timeout);
    db.event.mockResolvedValue(ok(ev({ status: 'cancelled' })));
    const r = await showActions({ kind: 'event', row: ev() });
    await openCancel();
    await confirmCancel();
    expect(await screen.findByText('Booking cancelled')).toBeTruthy();
    expect(within(screen.getByTestId('cancel-sheet')).queryByText(/refund/i)).toBeNull();
    expect(screen.queryByText(/Couldn’t cancel/)).toBeNull();
    await r.unmount();
  });

  it('a lost answer with the booking unchanged: Check again re-reads, never re-posts', async () => {
    cancelMock.mockResolvedValue(timeout);
    db.event.mockResolvedValueOnce(ok(ev())).mockResolvedValueOnce(ok(ev({ status: 'cancelled' })));
    const r = await showActions({ kind: 'event', row: ev() });
    await openCancel();
    await confirmCancel();
    expect(
      await screen.findByText(
        'We couldn’t confirm whether your booking was cancelled. Check again.',
      ),
    ).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Check again' }));
    expect(await screen.findByText('Booking cancelled')).toBeTruthy();
    expect(cancelMock).toHaveBeenCalledTimes(1);
    await r.unmount();
  });

  it('an unsettled cancel opens on Check again', async () => {
    unsettled.set(USER, 'event', 'e1', {
      action: 'cancel',
      sentAt: Date.now(),
      email: null,
      answered: false,
    });
    db.event.mockResolvedValue(ok(ev()));
    const r = await showActions({ kind: 'event', row: ev() });
    await openCancel();
    expect(
      screen.getByText('We couldn’t confirm whether your booking was cancelled. Check again.'),
    ).toBeTruthy();
    expect(
      within(screen.getByTestId('cancel-sheet')).queryByRole('button', { name: 'Cancel booking' }),
    ).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Check again' }));
    expect(db.event).toHaveBeenCalledWith(USER, 'e1');
    expect(cancelMock).not.toHaveBeenCalled();
    await r.unmount();
  });
});

describe('Cancel sheet: the refund the server works out', () => {
  const hotel = { kind: 'hotel', row: ho(futureHotel) } as const;
  const half = ok({ paid: 300000, refund: 150000, policy: 'flexible' });
  const cancelButton = () =>
    within(screen.getByTestId('cancel-sheet')).queryByRole('button', { name: 'Cancel booking' });

  it('shows the exact amount and why, sends that amount, and says it again when done', async () => {
    quoteMock.mockResolvedValue(half);
    cancelMock.mockResolvedValue(
      ok({ refunded: true, refundTo: 'paymentMethod', refundAmount: null }),
    );
    const r = await showActions(hotel);
    await openCancel();
    expect(
      await screen.findByText('You’ll get back ₦150,000 of the ₦300,000 you paid.'),
    ).toBeTruthy();
    expect(
      screen.getByText(
        'Full refund if you cancel at least 24 hours before check-in. After that, 50% back.',
      ),
    ).toBeTruthy();
    await confirmCancel();
    expect(cancelMock).toHaveBeenCalledWith({}, 'hotel', hotel.row.id, 150000);
    expect(
      await screen.findByText(
        'Your refund of ₦150,000 has been started. It goes back to your payment method.',
      ),
    ).toBeTruthy();
    await r.unmount();
  });

  it('nothing back: says so before and after, and never sends them to support', async () => {
    quoteMock.mockResolvedValue(ok({ paid: 300000, refund: 0, policy: 'non_refundable' }));
    cancelMock.mockResolvedValue(ok({ refunded: false, refundTo: null, refundAmount: null }));
    const r = await showActions(hotel);
    await openCancel();
    expect(await screen.findByText('You won’t get a refund.')).toBeTruthy();
    await confirmCancel();
    expect(
      await screen.findByText('There’s no refund under this booking’s cancellation policy.'),
    ).toBeTruthy();
    await r.unmount();
  });

  it('while the amount is being worked out, nothing can be cancelled', async () => {
    quoteMock.mockReturnValue(new Promise(() => undefined));
    const r = await showActions(hotel);
    await tapCancel();
    expect(screen.getByText('Working out your refund…')).toBeTruthy();
    expect(cancelButton()).toBeDisabled();
    await r.unmount();
  });

  it('couldn’t check: neutral words, Try again asks again, no cancel without an amount', async () => {
    quoteMock.mockResolvedValueOnce(timeout).mockResolvedValue(half);
    const r = await showActions(hotel);
    await openCancel();
    expect(await screen.findByText(/We couldn’t work out your refund/)).toBeTruthy();
    expect(cancelButton()).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText(/₦150,000 of the ₦300,000/)).toBeTruthy();
    expect(cancelMock).not.toHaveBeenCalled();
    await r.unmount();
  });

  it('the refund changed meanwhile: nothing cancelled, the new amount, and a fresh choice', async () => {
    quoteMock
      .mockResolvedValueOnce(ok({ paid: 300000, refund: 300000, policy: 'flexible' }))
      .mockResolvedValue(half);
    cancelMock.mockResolvedValue(err({ kind: 'conflict', code: 'refund_changed' }));
    const stale = jest.spyOn(QueryClient.prototype, 'invalidateQueries');
    const r = await showActions(hotel);
    await openCancel();
    expect(await screen.findByText('You’ll get back the full ₦300,000.')).toBeTruthy();
    await confirmCancel();
    expect(await screen.findByText(/₦150,000 of the ₦300,000/)).toBeTruthy();
    expect(screen.getByText(/nothing was cancelled/)).toBeTruthy();
    // The page's own refund line is out of date too.
    const asked = stale.mock.calls.map(([f]) => JSON.stringify(f?.queryKey));
    stale.mockRestore();
    expect(asked.some((k) => k.includes('refund'))).toBe(true);
    await confirmCancel();
    expect(cancelMock).toHaveBeenLastCalledWith({}, 'hotel', hotel.row.id, 150000);
    await r.unmount();
  });

  it('a booking that can’t be cancelled says so before the try', async () => {
    quoteMock.mockResolvedValue(err({ kind: 'conflict', code: 'check_in_passed' }));
    const r = await showActions(hotel);
    await openCancel();
    expect(
      await screen.findByText('Check-in has passed, so this booking can’t be cancelled.'),
    ).toBeTruthy();
    expect(cancelButton()).toBeNull();
    await r.unmount();
  });

  it('the amount stays on screen while the cancel is sent, and is asked for once', async () => {
    quoteMock.mockResolvedValue(half);
    cancelMock.mockReturnValue(new Promise(() => undefined));
    const r = await showActions(hotel);
    await openCancel();
    await screen.findByText(/₦150,000 of the ₦300,000/);
    await confirmCancel();
    expect(cancelMock).toHaveBeenCalledTimes(1);
    expect(screen.getByText(/₦150,000 of the ₦300,000/)).toBeTruthy();
    expect(screen.queryByText(/full refund will be sent/)).toBeNull();
    expect(quoteMock).toHaveBeenCalledTimes(1);
    await r.unmount();
  });

  it('a lost answer, closed and reopened: Check again, with no quote and no refund promised', async () => {
    quoteMock.mockResolvedValue(half);
    cancelMock.mockResolvedValue(timeout);
    db.hotel.mockResolvedValue(ok(hotel.row));
    const r = await showActions(hotel);
    await openCancel();
    await screen.findByText(/₦150,000 of the ₦300,000/);
    await confirmCancel();
    await screen.findByText(/couldn’t confirm whether/);
    await fireEvent.press(screen.getByRole('button', { name: 'Close' }));
    await tapCancel();
    expect(screen.getByRole('button', { name: 'Check again' })).toBeTruthy();
    expect(within(screen.getByTestId('cancel-sheet')).queryByText(/refund/i)).toBeNull();
    expect(quoteMock).toHaveBeenCalledTimes(1);
    await r.unmount();
  });

  it('opened on a lost cancel that never landed: the amount is asked for before Cancel returns', async () => {
    unsettled.set(USER, 'hotel', hotel.row.id, {
      action: 'cancel',
      sentAt: 0,
      email: null,
      answered: true,
    });
    quoteMock.mockResolvedValue(half);
    cancelMock.mockResolvedValue(ok({ refunded: true, refundTo: null, refundAmount: null }));
    db.hotel.mockResolvedValue(ok(hotel.row));
    const r = await showActions(hotel);
    await tapCancel();
    expect(quoteMock).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: 'Check again' }));
    expect(await screen.findByText(/₦150,000 of the ₦300,000/)).toBeTruthy();
    expect(screen.getByText(/Couldn’t cancel your booking/)).toBeTruthy();
    await confirmCancel();
    expect(cancelMock).toHaveBeenCalledWith({}, 'hotel', hotel.row.id, 150000);
    await r.unmount();
  });

  it('the refund changed but the new amount won’t load: says that, and Try again', async () => {
    quoteMock.mockResolvedValueOnce(half).mockResolvedValue(timeout);
    cancelMock.mockResolvedValue(err({ kind: 'conflict', code: 'refund_changed' }));
    const r = await showActions(hotel);
    await openCancel();
    await screen.findByText(/₦150,000 of the ₦300,000/);
    await confirmCancel();
    expect(await screen.findByText(/We couldn’t work out your refund/)).toBeTruthy();
    expect(screen.queryByText(/Check the amount/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
    expect(cancelButton()).toBeNull();
    await r.unmount();
  });

  it('the refund changed and it can’t be cancelled any more: gives that reason', async () => {
    quoteMock
      .mockResolvedValueOnce(half)
      .mockResolvedValue(err({ kind: 'conflict', code: 'check_in_passed' }));
    cancelMock.mockResolvedValue(err({ kind: 'conflict', code: 'refund_changed' }));
    const r = await showActions(hotel);
    await openCancel();
    await screen.findByText(/₦150,000 of the ₦300,000/);
    await confirmCancel();
    expect(await screen.findByText(/Check-in has passed/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Back to booking' })).toBeTruthy();
    await r.unmount();
  });

  it('a free booking: nothing to refund, never "under the cancellation policy"', async () => {
    quoteMock.mockResolvedValue(ok({ paid: 0, refund: 0, policy: null }));
    cancelMock.mockResolvedValue(ok({ refunded: false, refundTo: null, refundAmount: null }));
    const r = await showActions({ kind: 'event', row: ev() });
    await openCancel();
    expect(
      await screen.findByText('You didn’t pay for this booking, so there’s nothing to refund.'),
    ).toBeTruthy();
    await confirmCancel();
    expect(await screen.findByText('Booking cancelled')).toBeTruthy();
    expect(within(screen.getByTestId('cancel-sheet')).queryByText(/refund/i)).toBeNull();
    await r.unmount();
  });

  it.each([
    ['an ended session', { kind: 'auth' }, /Your session has ended/, 'Back to booking'],
    ['too many tries', { kind: 'rateLimited', retryAfterSec: 20 }, /Too many tries/, 'Try again'],
  ] as const)('%s reads as itself, not as a bad connection', async (_n, error, words, button) => {
    quoteMock.mockResolvedValue(err(error as ApiError));
    const r = await showActions(hotel);
    await openCancel();
    expect(await screen.findByText(words)).toBeTruthy();
    expect(screen.queryByText(/Check your connection/)).toBeNull();
    expect(screen.getByRole('button', { name: button })).toBeTruthy();
    expect(cancelButton()).toBeNull();
    await r.unmount();
  });

  it('VoiceOver hears the amount when it arrives', async () => {
    const say = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    quoteMock.mockResolvedValue(half);
    const r = await showActions(hotel);
    await openCancel();
    await screen.findByText(/₦150,000 of the ₦300,000/);
    expect(say).toHaveBeenCalledWith('You’ll get back ₦150,000 of the ₦300,000 you paid.');
    await r.unmount();
  });

  it('an unpaid booking: nothing charged, and 0 is never sent as agreed', async () => {
    quoteMock.mockResolvedValue(ok({ paid: 0, refund: 0, policy: null }));
    cancelMock.mockResolvedValue(ok({ refunded: false, refundTo: null, refundAmount: 0 }));
    const row = ev({ status: 'pending', payment_status: 'pending' });
    const r = await showActions({ kind: 'event', row });
    await openCancel();
    expect(await screen.findByText('You haven’t paid, so nothing is charged.')).toBeTruthy();
    await confirmCancel();
    expect(cancelMock).toHaveBeenCalledWith({}, 'event', row.id, null);
    await r.unmount();
  });

  describe('an unpaid booking with a payment under way', () => {
    const unpaidRow = ev({ status: 'pending', payment_status: 'pending' });
    // The server's "now" in this file is 11:00.
    const pendingAt = (created_at: string) =>
      ok({
        hasPaid: false as const,
        hasPending: true as const,
        payment: { reference: 'ref1', status: 'pending', created_at },
      });
    const verified = (provider_status: string | null, status = 'pending', error?: string) =>
      ok({ verified: false, status, provider_status, error });
    const OLD = '2026-10-13T09:00:00Z';
    const sheet = () => within(screen.getByTestId('cancel-sheet'));
    const mayCancel = () => sheet().queryByRole('button', { name: 'Cancel booking' }) !== null;

    beforeEach(() => {
      quoteMock.mockResolvedValue(ok({ paid: 0, refund: 0, policy: null }));
      checkMock.mockResolvedValue(pendingAt(OLD));
    });

    it.each(['ongoing', 'pending', 'processing', 'queued'])(
      'Paystack %s: it can’t be cancelled, and never says "you haven’t paid"',
      async (ps) => {
        verifyMock.mockResolvedValue(verified(ps));
        const r = await showActions({ kind: 'event', row: unpaidRow });
        await openCancel();
        expect(await screen.findByText(/still confirming a payment for this booking/)).toBeTruthy();
        expect(screen.queryByText(/You haven’t paid/)).toBeNull();
        expect(mayCancel()).toBe(false);
        expect(sheet().getByRole('button', { name: 'Back to booking' })).toBeTruthy();
        await r.unmount();
      },
    );

    it('taken but not matched: says our team is checking it', async () => {
      verifyMock.mockResolvedValue(verified('success'));
      const r = await showActions({ kind: 'event', row: unpaidRow });
      await openCancel();
      expect(
        await screen.findByText(
          'We’ve got your payment, but something doesn’t match. Our team is checking it, so please don’t pay again.',
        ),
      ).toBeTruthy();
      expect(screen.queryByText(/You haven’t paid/)).toBeNull();
      expect(mayCancel()).toBe(false);
      expect(screen.queryByText('This can’t be undone.')).toBeNull();
      await r.unmount();
    });

    it.each([
      ['the check got no answer', () => checkMock.mockResolvedValue(timeout)],
      ['Paystack couldn’t be asked', () => verifyMock.mockResolvedValue(timeout)],
      [
        'the server couldn’t ask Paystack, however old it is',
        () => verifyMock.mockResolvedValue(verified(null, 'pending', 'Paystack API error: 503')),
      ],
    ])('%s: couldn’t check, with Try again, and no cancel', async (_name, arrange) => {
      verifyMock.mockResolvedValue(verified('abandoned'));
      arrange();
      const r = await showActions({ kind: 'event', row: unpaidRow });
      await openCancel();
      expect(await screen.findByText(/We couldn’t check your booking/)).toBeTruthy();
      expect(screen.queryByText(/You haven’t paid/)).toBeNull();
      expect(mayCancel()).toBe(false);
      expect(sheet().getByRole('button', { name: 'Try again' })).toBeTruthy();
      await r.unmount();
    });

    it('a wallet payment whose answer was lost may still land: no cancel', async () => {
      checkMock.mockResolvedValue(noPayment);
      await walletTries.send(walletTryKey(USER, 'event', unpaidRow.id), () =>
        Promise.resolve(timeout),
      );
      const r = await showActions({ kind: 'event', row: unpaidRow });
      await openCancel();
      expect(
        await screen.findByText(/We’re still confirming a payment for this booking/),
      ).toBeTruthy();
      expect(mayCancel()).toBe(false);
      await r.unmount();
    });

    it('… but not for good: once it can’t land and the server says no payment, they can cancel', async () => {
      checkMock.mockResolvedValue(noPayment);
      const now = jest.spyOn(Date, 'now').mockReturnValue(0);
      await walletTries.send(walletTryKey(USER, 'event', unpaidRow.id), () =>
        Promise.resolve(timeout),
      );
      now.mockReturnValue(CANT_LAND_AFTER_MS);
      const r = await showActions({ kind: 'event', row: unpaidRow });
      await openCancel();
      now.mockRestore();
      expect(await screen.findByText('You haven’t paid, so nothing is charged.')).toBeTruthy();
      expect(mayCancel()).toBe(true);
      await r.unmount();
    });

    it('a payment page nobody ever used (Paystack has no such payment) doesn’t stop the cancel', async () => {
      verifyMock.mockResolvedValue(
        verified(
          null,
          'pending',
          'Payment verification failed after 3 attempts: Transaction reference not found.',
        ),
      );
      const r = await showActions({ kind: 'event', row: unpaidRow });
      await openCancel();
      expect(await screen.findByText('You haven’t paid, so nothing is charged.')).toBeTruthy();
      expect(mayCancel()).toBe(true);
      await r.unmount();
    });

    it('the server’s own quote refuses for a payment under way: says why', async () => {
      checkMock.mockResolvedValue(noPayment);
      quoteMock.mockResolvedValue(err({ kind: 'conflict', code: 'payment_in_progress' }));
      const r = await showActions({ kind: 'event', row: unpaidRow });
      await openCancel();
      expect(await screen.findByText(/still confirming a payment for this booking/)).toBeTruthy();
      expect(mayCancel()).toBe(false);
      await r.unmount();
    });

    it('a checkout they gave up on doesn’t stop the cancel', async () => {
      verifyMock.mockResolvedValue(verified('abandoned', 'failed'));
      const r = await showActions({ kind: 'event', row: unpaidRow });
      await openCancel();
      expect(await screen.findByText('You haven’t paid, so nothing is charged.')).toBeTruthy();
      expect(mayCancel()).toBe(true);
      await r.unmount();
    });

    it('the check finds it paid: the refund it gives is asked for after that', async () => {
      verifyMock.mockImplementation(() => {
        quoteMock.mockResolvedValue(half);
        return Promise.resolve(ok({ verified: true, status: 'completed' }));
      });
      const r = await showActions({ kind: 'event', row: unpaidRow });
      await openCancel();
      expect(await screen.findByText(/₦150,000 of the ₦300,000/)).toBeTruthy();
      await r.unmount();
    });

    it('the server refuses the cancel for a payment that started since: says why', async () => {
      verifyMock.mockResolvedValue(verified('abandoned'));
      cancelMock.mockResolvedValue(err({ kind: 'conflict', code: 'payment_in_progress' }));
      const r = await showActions({ kind: 'event', row: unpaidRow });
      await openCancel();
      await confirmCancel();
      expect(await screen.findByText(/still confirming a payment for this booking/)).toBeTruthy();
      await r.unmount();
    });
  });

  it('a paid booking isn’t checked for a payment', async () => {
    quoteMock.mockResolvedValue(half);
    const r = await showActions({ kind: 'event', row: ev() });
    await openCancel();
    expect(checkMock).not.toHaveBeenCalled();
    await r.unmount();
  });

  it('paid since this copy was read: shows the amount before anything is sent', async () => {
    quoteMock.mockResolvedValue(half);
    const r = await showActions({
      kind: 'hotel',
      row: ho({ ...futureHotel, payment_status: 'pending' }),
    });
    await openCancel();
    expect(await screen.findByText(/₦150,000 of the ₦300,000/)).toBeTruthy();
    expect(screen.queryByText(/You haven’t paid/)).toBeNull();
    await r.unmount();
  });

  it('a lost cancel whose booking now reads refunded never says "you haven’t paid"', async () => {
    unsettled.set(USER, 'hotel', hotel.row.id, {
      action: 'cancel',
      sentAt: 0,
      email: null,
      answered: false,
    });
    const r = await showActions({
      kind: 'hotel',
      row: ho({ ...futureHotel, payment_status: 'refunded' }),
    });
    await tapCancel();
    expect(screen.getByRole('button', { name: 'Check again' })).toBeTruthy();
    expect(screen.queryByText(/You haven’t paid/)).toBeNull();
    await r.unmount();
  });

  it('the result names what was sent back, not what was shown', async () => {
    quoteMock.mockResolvedValue(ok({ paid: 300000, refund: 0, policy: 'non_refundable' }));
    cancelMock.mockResolvedValue(ok({ refunded: true, refundTo: null, refundAmount: 300000 }));
    const r = await showActions(hotel);
    await openCancel();
    await screen.findByText('You won’t get a refund.');
    await confirmCancel();
    expect(await screen.findByText(/Your refund of ₦300,000 has been started/)).toBeTruthy();
    await r.unmount();
  });
});

describe('Refund sheet', () => {
  it('an empty reason never reaches the server', async () => {
    const r = await showActions({ kind: 'event', row: ev() });
    await fireEvent.press(screen.getByRole('button', { name: 'Ask for a refund' }));
    await fireEvent.changeText(screen.getByTestId('refund-reason'), '   ');
    await fireEvent.press(screen.getByRole('button', { name: 'Send request' }));
    expect(screen.getByText('Tell the organiser why you’re asking for a refund.')).toBeTruthy();
    expect(refundMock).not.toHaveBeenCalled();
    await r.unmount();
  });

  it('sent: the request reads as sent and the row as requested', async () => {
    refundMock.mockResolvedValue(ok({ id: 'rr1' }));
    const r = await showActions({ kind: 'event', row: ev() });
    await fireEvent.press(screen.getByRole('button', { name: 'Ask for a refund' }));
    await fireEvent.changeText(screen.getByTestId('refund-reason'), '  I can’t attend  ');
    expect(screen.getByText('18 / 500')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Send request' }));
    expect(await screen.findByText('Request sent')).toBeTruthy();
    expect(refundMock).toHaveBeenCalledWith({}, 'e1', 'I can’t attend');
    await fireEvent.press(screen.getByRole('button', { name: 'Done' }));
    expect(await screen.findByLabelText('Refund requested')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Ask for a refund' })).toBeNull();
    await r.unmount();
  });

  it('a duplicate (409) reads as already asked, not an error', async () => {
    refundMock.mockResolvedValue(err({ kind: 'conflict', code: 'conflict' }));
    const r = await showActions({ kind: 'event', row: ev() });
    await fireEvent.press(screen.getByRole('button', { name: 'Ask for a refund' }));
    await fireEvent.changeText(screen.getByTestId('refund-reason'), 'Change of plans');
    await fireEvent.press(screen.getByRole('button', { name: 'Send request' }));
    expect(
      await screen.findByText('You’ve already asked for a refund for this booking.'),
    ).toBeTruthy();
    expect(screen.getByRole('header', { name: 'Refund requested' })).toBeTruthy();
    await r.unmount();
  });
});

describe('opened from a review request', () => {
  const stayed = { check_in_date: '2026-10-10', check_out_date: '2026-10-12' };
  const hotel = (over: Parameters<typeof ho>[0]) => ({ kind: 'hotel' as const, row: ho(over) });

  it('shows the review form at once, and only once', async () => {
    const r = await showActions(hotel(stayed), { reviewRequest: 'ready' });
    expect(await screen.findByRole('button', { name: 'Post review' })).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('button', { name: 'Post review' })).toBeNull();
    await r.unmount();
  });

  it('stays closed for a place already reviewed on this phone', async () => {
    const target = hotel(stayed);
    await mockKv.set(`bh.reviewed.${USER}`, JSON.stringify([target.row.hotel?.id]));
    const r = await showActions(target, { reviewRequest: 'ready' });
    expect(await screen.findByLabelText('Reviewed')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Post review' })).toBeNull();
    await r.unmount();
  });

  it('never opens by itself after the user opened and closed it while the booking loaded', async () => {
    const r = await showActions(hotel(stayed), { reviewRequest: 'waiting' });
    await fireEvent.press(await screen.findByRole('button', { name: 'Write a review' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Close' }));
    await act(() => new Promise<void>((done) => setTimeout(done, SHEET_GONE_MS + 50)));
    await r.setReviewRequest('ready');
    expect(screen.queryByRole('button', { name: 'Post review' })).toBeNull();
    await r.unmount();
  });

  it('opens when the booking arrives, but not after too long a wait', async () => {
    const quick = await showActions(hotel(stayed), { reviewRequest: 'waiting' });
    await screen.findByRole('button', { name: 'Write a review' });
    await quick.setReviewRequest('ready');
    expect(await screen.findByRole('button', { name: 'Post review' })).toBeTruthy();
    await quick.unmount();
    await act(() => new Promise<void>((done) => setTimeout(done, SHEET_GONE_MS + 50)));

    const slow = await showActions(hotel(stayed), { reviewRequest: 'waiting' });
    await screen.findByRole('button', { name: 'Write a review' });
    await act(() => new Promise<void>((done) => setTimeout(done, REVIEW_WAIT_MS + 50)));
    await slow.setReviewRequest('ready');
    expect(screen.queryByRole('button', { name: 'Post review' })).toBeNull();
    await slow.unmount();
  });

  it('waits for another open sheet to go away, then opens', async () => {
    const other = await renderHook(
      (v: { open: boolean }) => {
        useCountSheet(v.open);
      },
      { initialProps: { open: true } },
    );
    const r = await showActions(hotel(stayed), { reviewRequest: 'ready' });
    expect(await screen.findByRole('button', { name: 'Write a review' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Post review' })).toBeNull();
    await other.rerender({ open: false });
    expect(await screen.findByRole('button', { name: 'Post review' })).toBeTruthy();
    await r.unmount();
    await other.unmount();
  });

  it('stays closed when the booking can’t be reviewed', async () => {
    const r = await showActions(hotel(futureHotel), { reviewRequest: 'ready' });
    expect(await screen.findByRole('button', { name: 'Cancel booking' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Post review' })).toBeNull();
    await r.unmount();
  });
});

describe('with the page’s top card (Booking details A)', () => {
  it('shows what a cancel gives back above the actions', async () => {
    await render(
      <BookingActions
        userId={USER}
        email="me@example.com"
        target={{ kind: 'hotel', row: ho(futureHotel) }}
        today="2026-10-13"
        onTransferred={jest.fn()}
        onSeeWallet={jest.fn()}
        refundNote={{ title: 'Full refund until Mon 19 Oct, 2:00 pm', after: null }}
      />,
      { wrapper: wrapper(makeQueryClient()) },
    );
    expect(screen.getByRole('header', { name: 'If your plans change' })).toBeTruthy();
    expect(screen.getByText('Full refund until Mon 19 Oct, 2:00 pm')).toBeTruthy();
  });

  it('a review asked for in the card has no second row; its tap opens the form', async () => {
    const view = (taps: number) => (
      <BookingActions
        userId={USER}
        email="me@example.com"
        target={{ kind: 'event', row: pastEvent() }}
        today="2026-10-13"
        onTransferred={jest.fn()}
        onSeeWallet={jest.fn()}
        reviewInCard
        reviewTaps={taps}
      />
    );
    const r = await render(view(0), { wrapper: wrapper(makeQueryClient()) });
    expect(screen.queryByTestId('manage-booking')).toBeNull();
    expect(screen.queryByTestId('review-sheet')).toBeNull();
    await r.rerender(view(1));
    expect(screen.getByTestId('review-sheet')).toBeTruthy();
  });
});
