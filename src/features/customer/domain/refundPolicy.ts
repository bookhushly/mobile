import type { BookingKind } from '@/features/customer/domain/myBookings';
import { formatNaira } from '@/shared/lib/formatNaira';
import { lagosClock12, lagosToday, shortDate } from '@/shared/lib/lagosDay';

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
  // Owner, 2026-12-26: no event booking can be cancelled on its day, whatever the policy.
  const onTheDay = kind === 'event' ? ' You can’t cancel on the day of the event.' : '';
  return `Full refund if you cancel at least ${until} before ${start}. ${after}${deposit}${onTheDay}`;
}

/** What a cancel would give back now, as the server's quote says it. */
type Quote = {
  paid: number;
  refund: number;
  policy: string | null;
  /** The last moment for a full refund; null when there is none, undefined when not sent. */
  fullRefundUntil?: string | null | undefined;
};
export type RefundNote = { title: string; after: string | null };

export const AFTER_SHORT: ReadonlyMap<string, string> = new Map([
  ['flexible', 'After that, 50% back'],
  ['moderate', 'After that, 50% back'],
  ['strict', 'After that, 50% back, and nothing in the last 48 hours'],
  ['first_night_24h', 'After that, one night is charged'],
  ['first_night_48h', 'After that, one night is charged'],
]);

/**
 * "If your plans change" on a booking: the server's own deadline as a day and a time, or what comes
 * back now once it has gone. Null when nothing was paid, or nothing can be said for certain.
 */
export function refundNote(q: Quote, kind: BookingKind, nowMs: number): RefundNote | null {
  if (q.paid <= 0) return null;
  if (q.refund < q.paid)
    return {
      title:
        q.refund > 0
          ? `You’d get ${formatNaira(q.refund)} back if you cancel now`
          : 'No refund if you cancel',
      after: null,
    };
  const after = AFTER_SHORT.get(q.policy ?? '') ?? null;
  const until = Date.parse(q.fullRefundUntil ?? '');
  if (Number.isFinite(until) && until >= nowMs)
    return {
      title: `Full refund until ${shortDate(lagosToday(until))}, ${lagosClock12(q.fullRefundUntil ?? '')}`,
      after,
    };
  // Its first sentence is the deadline in words ("Full refund if you cancel before check-in").
  const words = refundPolicyText(q.policy, kind)?.split('. ')[0]?.replace(/\.$/, '') ?? null;
  return words === null ? null : { title: words, after };
}

const HOUR_MS = 3_600_000;
// Hours before check-in until which everything comes back (web lib/bookings/refund-policy.js).
const FREE_HOURS: ReadonlyMap<string, number> = new Map([
  ['flexible', 24],
  ['moderate', 120],
  ['strict', 168],
  ['first_night_24h', 24],
  ['first_night_48h', 48],
]);
const STRICT_NOTHING_HOURS = 48;

const DAY_MS = 24 * HOUR_MS;
const DEPOSIT = 'Any caution deposit comes back in full';
const sentences = (...parts: (string | null)[]): string | null => {
  const said = parts.filter((s) => s !== null);
  return said.length === 0 ? null : said.join('. ');
};

/**
 * What comes back if they pay for this stay now and cancel: the server only quotes a paid booking,
 * so these are its rules on the booking's own terms. It lets them cancel until the check-in day is
 * over, so the terms are said until then. Null when it can't be said for certain.
 */
export function stayRefund(
  {
    policy,
    checkIn,
    checkInTime,
    nights,
    kind,
  }: {
    policy: string | null | undefined;
    checkIn: string;
    /** As it was when they booked; null is 2 pm, as on the server. */
    checkInTime: string | null | undefined;
    nights: number;
    kind: 'hotel' | 'apartment';
  },
  nowMs: number,
): RefundNote | null {
  if (policy === undefined || checkInTime === undefined) return null;
  const time = /^\d{2}:\d{2}/.exec(checkInTime ?? '')?.[0] ?? '14:00';
  const start = Date.parse(`${checkIn}T${time}:00+01:00`);
  const dayEnds = Date.parse(`${checkIn}T00:00:00+01:00`) + DAY_MS;
  if (!Number.isFinite(start) || nowMs >= dayEnds) return null;
  if (policy === null)
    return {
      title:
        nowMs < start
          ? 'Full refund if you cancel before check-in'
          : 'Full refund if you cancel today',
      after: null,
    };
  const deposit = kind === 'apartment' ? DEPOSIT : null;
  if (policy === 'non_refundable')
    return { title: 'No refunds', after: deposit ?? 'You get nothing back if you cancel' };
  const free = FREE_HOURS.get(policy);
  if (free === undefined) return null;
  // One night is then the whole stay: "one night is charged" would sound like less than it is.
  const night = policy.startsWith('first_night');
  const until = start - free * HOUR_MS;
  if (nowMs <= until)
    return {
      title: `Full refund until ${shortDate(lagosToday(until))}, ${lagosClock12(new Date(until).toISOString())}`,
      after: sentences(
        night && nights <= 1
          ? 'After that, your night isn’t refunded'
          : (AFTER_SHORT.get(policy) ?? null),
        deposit,
      ),
    };
  if (night)
    return nights <= 1
      ? { title: 'Your night isn’t refunded if you cancel', after: deposit }
      : {
          title: 'One night is charged if you cancel',
          after: sentences('The rest is refunded', deposit),
        };
  if (policy !== 'strict') return { title: '50% back if you cancel', after: deposit };
  return nowMs > start - STRICT_NOTHING_HOURS * HOUR_MS
    ? { title: 'No refund if you cancel now', after: deposit }
    : {
        title: '50% back if you cancel',
        after: sentences('Nothing in the 48 hours before check-in', deposit),
      };
}
