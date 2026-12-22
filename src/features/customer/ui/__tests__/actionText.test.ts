import {
  cancelNotice,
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
