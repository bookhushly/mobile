import {
  cancelNotice,
  cancelRefundLine,
  cancelShareNotice,
  refundNotice,
  shareNotice,
  transferNotice,
} from '@/features/customer/ui/actionText';

it('a changed booking says to go back and pull to refresh (U8)', () => {
  expect(cancelNotice({ kind: 'refused', reason: 'bookingChanged' })).toEqual({
    tone: 'warning',
    message: 'This booking changed — go back and pull to refresh.',
  });
});

it('a transfer 400 covers the contact-email case (K2)', () => {
  expect(transferNotice({ kind: 'refused', reason: 'notTransferable' })).toEqual({
    tone: 'danger',
    message: 'These tickets can’t be sent to that address right now.',
  });
});

const SHARED = 'Some tickets on this booking belong to friends now, so it can’t be changed.';

it.each([
  ['cancel', cancelNotice],
  ['transfer', transferNotice],
  ['refund', refundNotice],
])('has_shared_tickets on %s says why, not "try again"', (_n, f) => {
  expect(f({ kind: 'refused', reason: 'hasSharedTickets' })).toEqual({
    tone: 'warning',
    message: SHARED,
  });
});

describe('cancelShareNotice: each refusal in its own words, never "pull to refresh"', () => {
  it.each([
    ['notPending', 'warning', 'This send was already answered.'],
    ['forbidden', 'danger', 'This ticket isn’t on your account.'],
    ['notFound', 'warning', 'This send is no longer waiting to be accepted.'],
    ['sharingClosed', 'warning', 'Sending closes 2 hours before the event'],
    ['sharingOff', 'warning', 'Ticket sharing is turned off for now. Your ticket stays with you.'],
  ] as const)('%s', (reason, tone, message) => {
    const n = cancelShareNotice({ kind: 'refused', reason });
    expect(n).toEqual({ tone, message });
    expect(n.message).not.toMatch(/pull to refresh/i);
  });

  it('a lost answer and a rate limit are neutral, never a refusal', () => {
    expect(cancelShareNotice({ kind: 'uncertain' }).tone).toBe('neutral');
    expect(cancelShareNotice({ kind: 'rateLimited', retryAfterSec: 3 }).tone).toBe('neutral');
  });
});

it('a send while the sharing switch is off says so, not "isn’t on your account"', () => {
  expect(shareNotice({ kind: 'refused', reason: 'sharingOff' })).toEqual({
    tone: 'warning',
    message: 'Ticket sharing is turned off for now. Your ticket stays with you.',
  });
  expect(shareNotice({ kind: 'refused', reason: 'notFound' }).message).toBe(
    'This ticket isn’t on your account.',
  );
});

describe('cancelRefundLine: says where the money went, and only when the server said', () => {
  const quote = { paid: 52500, refund: 52500, policy: null };
  it.each([
    [
      'paymentMethod',
      'Your refund of ₦52,500 has been started. It goes back to your payment method.',
    ],
    ['wallet', '₦52,500 has been added to your Bookhushly wallet.'],
    [null, 'Your refund of ₦52,500 has been started.'],
  ] as const)('%s', (refundTo, line) => {
    expect(cancelRefundLine({ refunded: true, refundTo, refundAmount: 52500 }, true, quote)).toBe(
      line,
    );
  });

  it('a wallet refund with no amount still reads as a sentence', () => {
    expect(cancelRefundLine({ refunded: true, refundTo: 'wallet', refundAmount: null }, true)).toBe(
      'Your refund has been added to your Bookhushly wallet.',
    );
  });

  it('a refund that failed never names a place', () => {
    expect(
      cancelRefundLine({ refunded: false, refundTo: null, refundAmount: 0 }, true, quote),
    ).toBe('No refund was sent automatically. Contact us on bookhushly.com if you were charged.');
  });
});
