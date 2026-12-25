import type { BookingKind } from '@/features/customer/domain/myBookings';

// The refund policies the server enforces, in words. The codes and the wording follow the web's
// lib/bookings/refund-policy.js: change both together. The amounts are always the server's.

const FREE_UNTIL: ReadonlyMap<string, string> = new Map([
  ['flexible', '24 hours'],
  ['moderate', '5 days'],
  ['strict', '7 days'],
  ['first_night_24h', '24 hours'],
  ['first_night_48h', '48 hours'],
]);

const AFTER: ReadonlyMap<string, string> = new Map([
  ['strict', 'After that, 50% back, and nothing in the last 48 hours.'],
  ['first_night_24h', 'After that, one night is charged and the rest is refunded.'],
  ['first_night_48h', 'After that, one night is charged and the rest is refunded.'],
]);

/**
 * One policy in words. `null` (the vendor hasn't chosen) is a full refund. `undefined` (not read)
 * or a code this version doesn't know says nothing: never a promise we can't check.
 */
export function refundPolicyText(
  code: string | null | undefined,
  kind: BookingKind,
): string | null {
  if (code === undefined) return null;
  if (code === null) {
    return kind === 'event'
      ? 'Full refund if you cancel before the day of the event.'
      : 'Full refund if you cancel before check-in.';
  }
  const deposit = kind === 'apartment' ? ' Any caution deposit comes back in full.' : '';
  if (code === 'non_refundable') {
    return `Non-refundable. You get nothing back if you cancel.${deposit}`;
  }
  const until = FREE_UNTIL.get(code);
  if (until === undefined) return null;
  const start = kind === 'event' ? 'the event starts' : 'check-in';
  const after = AFTER.get(code) ?? 'After that, 50% back.';
  return `Full refund if you cancel at least ${until} before ${start}. ${after}${deposit}`;
}
