// What an event's page says about when, where and your money back (owner, 2026-12-26, event page
// F). Pure: the clock is passed in.
import {
  AFTER_SHORT,
  refundPolicyText,
  type RefundNote,
} from '@/features/customer/domain/refundPolicy';
import {
  daysBetween,
  isIsoDate,
  lagosClock12,
  lagosTime,
  lagosToday,
  shortDate,
  type IsoDate,
} from '@/shared/lib/lagosDay';

type When = { event_date: string | null; event_end_date: string | null; event_time: string | null };

const HOUR_MS = 3_600_000;

const dayOf = (s: string | null): IsoDate | null => {
  const d = s?.slice(0, 10) ?? '';
  return isIsoDate(d) ? d : null;
};

/** "In 5 days, Ada"; null once it is over, or when the date can't be read. */
export function eventSoon(e: When, nowMs: number, firstName: string | null): string | null {
  const start = dayOf(e.event_date);
  if (start === null) return null;
  const today = lagosToday(nowMs);
  const days = daysBetween(today, start);
  const end = dayOf(e.event_end_date) ?? start;
  if (days < 0 && daysBetween(today, end) < 0) return null;
  const soon =
    days < 0
      ? 'On now'
      : days === 0
        ? 'Today'
        : days === 1
          ? 'Tomorrow'
          : `In ${String(days)} days`;
  return firstName === null ? soon : `${soon}, ${firstName}`;
}

// Days with the same date every year; the moving holidays are left out rather than guessed.
const SPECIAL: ReadonlyMap<string, string> = new Map([
  ['01-01', 'New Year’s Day'],
  ['02-14', 'Valentine’s Day'],
  ['06-12', 'Democracy Day'],
  ['10-01', 'Independence Day'],
  ['12-24', 'Christmas Eve'],
  ['12-25', 'Christmas Day'],
  ['12-26', 'Boxing Day'],
  ['12-31', 'New Year’s Eve'],
]);

/** "New Year’s Eve" for a one-day event on it. */
export function specialDay(e: When): string | null {
  const start = dayOf(e.event_date);
  if (start === null || daysBetween(start, dayOf(e.event_end_date) ?? start) > 0) return null;
  return SPECIAL.get(start.slice(5)) ?? null;
}

/** "Terra Kulture, Victoria Island, Lagos" as the place and the area under it. */
export function venueParts(location: string | null): { name: string; area: string | null } | null {
  const parts = (location ?? '')
    .split(',')
    .map((p) => p.trim())
    .filter((p) => p !== '');
  const [name, ...rest] = parts;
  return name === undefined ? null : { name, area: rest.length === 0 ? null : rest.join(', ') };
}

/** An event held online has nowhere to get directions to. */
export function isOnlinePlace(location: string | null): boolean {
  return /^(online|virtual)\b/i.test(location?.trim() ?? '');
}

/** The start as the server counts it: the event's day, at its Lagos time of day (else midnight). */
function startMs(e: When): number | null {
  const day = dayOf(e.event_date);
  if (day === null) return null;
  const raw = e.event_time ?? '';
  const time = /^\d{2}:\d{2}/.exec(raw)?.[0] ?? (lagosTime(raw) || '00:00');
  const ms = Date.parse(`${day}T${time}:00+01:00`);
  return Number.isFinite(ms) ? ms : null;
}

// Hours before the start until which everything comes back (web lib/bookings/refund-policy.js).
const FREE_HOURS: ReadonlyMap<string, number> = new Map([
  ['flexible', 24],
  ['moderate', 120],
  ['strict', 168],
]);
const STRICT_NOTHING_HOURS = 48;

/**
 * What comes back if they buy now and cancel, before there is a booking to ask the server about:
 * the same rules as the server's, from the event's own policy. Null when it can't be said for
 * certain. The booking's own page shows the server's answer.
 */
export function eventRefund(
  policy: string | null | undefined,
  e: When,
  nowMs: number,
): RefundNote | null {
  const start = startMs(e);
  if (policy === undefined || (start !== null && nowMs >= start)) return null;
  if (policy === null) return { title: 'Full refund until the day of the event', after: null };
  if (policy === 'non_refundable')
    return { title: 'No refunds', after: 'You get nothing back if you cancel' };
  const free = FREE_HOURS.get(policy);
  if (free === undefined || start === null) {
    const words = refundPolicyText(policy, 'event');
    return words === null ? null : { title: 'If your plans change', after: words };
  }
  const until = start - free * HOUR_MS;
  if (nowMs <= until)
    return {
      title: `Full refund until ${shortDate(lagosToday(until))}, ${lagosClock12(new Date(until).toISOString())}`,
      after: AFTER_SHORT.get(policy) ?? null,
    };
  if (policy === 'strict') {
    return nowMs > start - STRICT_NOTHING_HOURS * HOUR_MS
      ? { title: 'No refund if you cancel now', after: null }
      : { title: '50% back if you cancel', after: 'Nothing in the last 48 hours' };
  }
  return { title: '50% back if you cancel', after: null };
}

/** A photo shown whole inside a box: its own shape, as large as the box allows. */
export function fitWhole(
  ratio: number,
  box: { width: number; height: number },
): { width: number; height: number } {
  const width = Math.min(box.width, box.height * ratio);
  return { width: Math.round(width), height: Math.round(width / ratio) };
}
