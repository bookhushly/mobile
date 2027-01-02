import type { WalletPaid } from '@/features/customer/schemas/checkout';
import type { ApiError } from '@/shared/lib/errors';
import { formatNaira } from '@/shared/lib/formatNaira';
import type { Result } from '@/shared/lib/result';

// What an answer to paying from the wallet means. Sending it again is always safe: the server
// never pays for the same booking twice. Same rules as the website (`lib/checkout/wallet-choice.js`).

export type WalletPayAnswer =
  /** The money is taken. `finished`: the booking is confirmed too, or so the server says. */
  | { next: 'confirm'; reference: string; finished: boolean }
  /** It was cancelled meanwhile. `pending`: the money is still on its way back. */
  | { next: 'refunded'; pending: boolean }
  | { next: 'already_paid' }
  /** Back to the page, read again: something isn't as it was shown. */
  | { next: 'look_again'; words: string }
  /** Refused. `over`: the booking itself is gone. */
  | { next: 'stop'; words: string; over: boolean }
  /** `unsure`: it may have been taken. */
  | { next: 'try_again'; words: string; unsure: boolean };

const NOT_TAKEN_CODES = ['unavailable', 'listing_check_failed'];
/**
 * Nothing was sent this time, or the server said nothing was taken. "Just now": after the app was
 * closed we can't speak for an earlier try.
 */
export const NOT_TAKEN = 'We couldn’t take this payment. Nothing was taken just now, so try again.';
export const NOT_SURE = 'We couldn’t tell if this was paid. Try again: you won’t be charged twice.';
export const STILL_CLEARING =
  'Your earlier payment is still going through. Paying again now could charge you twice.';
/** Taken, but it doesn't match what we asked for (owner's words, 2027-01-01). */
export const PAYMENT_TAKEN =
  'We’ve got your payment, but something doesn’t match. Our team is checking it, so please don’t pay again.';
/** Nobody could say how the earlier one stands: it may still take their money. */
export const CANT_CHECK_EARLIER =
  'We couldn’t check your earlier payment yet. Wait a few minutes before you pay again.';

/** The server's words for these aren't sentences for a customer. */
const REFUSED: ReadonlyMap<string, string> = new Map([
  ['forbidden', 'This booking belongs to another account.'],
  ['not_found', 'We couldn’t find this booking.'],
]);

function field(e: ApiError, key: string): unknown {
  const body = 'body' in e ? e.body : undefined;
  return typeof body === 'object' && body !== null
    ? (Reflect.get(body, key) as unknown)
    : undefined;
}

/** `unsure`: an earlier try got no clear answer, so it may have been taken then. */
export function walletPayAnswer(
  r: Result<WalletPaid, ApiError>,
  { unsure = false }: { unsure?: boolean } = {},
): WalletPayAnswer {
  if (r.ok) {
    const a = r.value;
    return a.success
      ? {
          next: 'confirm',
          reference: a.payment.reference,
          finished: a.payment.status === 'completed',
        }
      : { next: 'refunded', pending: a.status !== 'refunded' };
  }
  const e = r.error;
  const code = 'code' in e ? (e.code ?? '') : '';
  const said = field(e, 'error');
  if (e.kind === 'auth')
    return { next: 'look_again', words: 'You’re signed out. Sign in again, then pay.' };
  if (e.kind === 'rateLimited')
    return {
      next: 'try_again',
      words:
        'That’s too many tries for now. Wait a little, then try again. You won’t be charged twice.',
      unsure,
    };
  if (NOT_TAKEN_CODES.includes(code) && !unsure)
    return { next: 'try_again', words: NOT_TAKEN, unsure: false };
  const refusal =
    e.kind === 'forbidden' ||
    e.kind === 'notFound' ||
    e.kind === 'conflict' ||
    (e.kind === 'unknown' && e.status !== undefined && e.status >= 400);
  if (!refusal) return { next: 'try_again', words: NOT_SURE, unsure: true };
  switch (code) {
    case 'insufficient_balance': {
      const by = field(e, 'short_by');
      return {
        next: 'look_again',
        words:
          typeof by === 'number' && by > 0
            ? `Your wallet is ${formatNaira(by)} short for this. Nothing was taken.`
            : 'There isn’t enough in your wallet for this. Nothing was taken.',
      };
    }
    case 'price_changed':
      return {
        next: 'look_again',
        words: 'The price has changed, so nothing was taken. Check it, then pay.',
      };
    case 'already_paid':
      return { next: 'already_paid' };
  }
  // Only what our server words is a refusal.
  const words = REFUSED.get(code) ?? (typeof said === 'string' && said !== '' ? said : null);
  if (code === '' || words === null) return { next: 'try_again', words: NOT_SURE, unsure: true };
  if (code === 'payment_in_progress') return { next: 'look_again', words };
  return { next: 'stop', words: `${words} Nothing was taken.`, over: code === 'booking_cancelled' };
}
