// What an event's page says about when, where and your money back (owner, 2026-12-26, event page
// H). Pure: the clock is passed in.
import {
  AFTER_SHORT,
  refundPolicyText,
  type RefundNote,
} from '@/features/customer/domain/refundPolicy';
import {
  dayParts,
  daysBetween,
  isIsoDate,
  lagosClock12,
  lagosTime,
  lagosToday,
  longDate,
  shortDate,
  type IsoDate,
} from '@/shared/lib/lagosDay';

type When = { event_date: string | null; event_end_date: string | null; event_time: string | null };

const HOUR_MS = 3_600_000;

const dayOf = (s: string | null): IsoDate | null => {
  const d = s?.slice(0, 10) ?? '';
  return isIsoDate(d) ? d : null;
};

/** Days until it starts, or `now` between its days; null once over, or when the date can't be read. */
export function eventIn(e: When, nowMs: number): number | 'now' | null {
  const start = dayOf(e.event_date);
  if (start === null) return null;
  const begins = startMs(e);
  const today = lagosToday(nowMs);
  const days = daysBetween(today, start);
  const end = dayOf(e.event_end_date) ?? start;
  if (days < 0 && daysBetween(today, end) < 0) return null;
  // Once it has started, the page says so itself; when it ends today isn't known.
  const timed = (e.event_time ?? '') !== '';
  if (days === 0 && end === start && timed && begins !== null && nowMs >= begins) return null;
  return days < 0 ? 'now' : days;
}

/** "In 5 days, Ada"; null when there is nothing to count down to. */
export function eventSoon(e: When, nowMs: number, firstName: string | null): string | null {
  const days = eventIn(e, nowMs);
  if (days === null) return null;
  const soon =
    days === 'now'
      ? 'On now'
      : days === 0
        ? 'Today'
        : days === 1
          ? 'Tomorrow'
          : `In ${String(days)} days`;
  return firstName === null ? soon : `${soon}, ${firstName}`;
}

/** Its last day has gone. */
export function eventOver(e: When, nowMs: number): boolean {
  const end = dayOf(e.event_end_date) ?? dayOf(e.event_date);
  return end !== null && daysBetween(lagosToday(nowMs), end) < 0;
}

/** The date as a small calendar and in words, and when it starts; null when it can't be read. */
export function eventCalendar(
  e: When,
  nowMs: number,
): { month: string; day: string; title: string; sub: string | null } | null {
  const start = dayOf(e.event_date);
  if (start === null) return null;
  const end = dayOf(e.event_end_date) ?? start;
  const { month, day } = dayParts(start);
  const begins = (e.event_time ?? '') === '' ? null : startMs(e);
  return {
    month,
    day,
    title:
      daysBetween(start, end) > 0 ? `${shortDate(start)} to ${shortDate(end)}` : longDate(start),
    sub:
      begins === null
        ? null
        : `${nowMs >= begins ? 'Started' : 'Starts'} at ${lagosClock12(new Date(begins).toISOString())}`,
  };
}

/** The longest opening that is still a heading: about four lines on a phone. */
const LEAD_MAX = 120;
// A full stop after one of these, or after a single letter, doesn't end the sentence.
const SHORT_FORM = /(?:^|[\s(.])(?:dr|mr|mrs|ms|st|prof|rev|hon|vs|no|feat|ft|jr|sr|[a-z])\.$/i;

/** The organiser's first sentence, set large, and the rest. No lead when the opening is too long. */
export function introParts(text: string): { lead: string | null; rest: string | null } {
  const body = text.trimStart();
  // Organisers write this, at any length: only the part a lead could fill is searched.
  const opening = body.slice(0, LEAD_MAX + 2);
  for (const m of opening.matchAll(/[.!?]+(?=\s)|\n|$/g)) {
    const end = m.index + m[0].length;
    if (m[0] === '' && opening.length < body.length) break;
    const lead = opening.slice(0, end).trim();
    if (lead === '' || lead.length > LEAD_MAX) break;
    if (m[0] === '.' && SHORT_FORM.test(lead)) continue;
    const rest = body.slice(end).trim();
    return { lead, rest: rest === '' ? null : rest };
  }
  return { lead: null, rest: text };
}

/** "Terra Kulture, Victoria Island, Lagos" as the place and the area under it. */
export function venueParts(location: string | null): { name: string; area: string | null } | null {
  const parts = (location ?? '')
    .split(',')
    .map((p) => p.trim())
    .filter((p) => p !== '');
  // "12, Adeola Odeku Street": a house number is not a place's name.
  if (parts.length > 1 && /^\d+\w?$/.test(parts[0] ?? ''))
    parts.splice(0, 2, `${parts[0] ?? ''} ${parts[1] ?? ''}`);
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
const HALF_UNTIL_THE_DAY = 'After that, 50% back until the day of the event';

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
  // The server refuses every cancel from the start of the event's day (the owner's rule, 2026-12-26), so
  // nothing is promised then, whatever the policy says.
  const day = dayOf(e.event_date);
  if (day !== null && nowMs >= Date.parse(`${day}T00:00:00+01:00`))
    return { title: 'Can’t be cancelled on the day', after: null };
  if (policy === null) return { title: 'Full refund until the day of the event', after: null };
  if (policy === 'non_refundable')
    return { title: 'No refunds', after: 'You get nothing back if you cancel' };
  const free = FREE_HOURS.get(policy);
  if (free === undefined || start === null) {
    const words = refundPolicyText(policy, 'event');
    return words === null ? null : { title: words, after: null };
  }
  const until = start - free * HOUR_MS;
  if (nowMs <= until)
    return {
      title: `Full refund until ${shortDate(lagosToday(until))}, ${lagosClock12(new Date(until).toISOString())}`,
      after: policy === 'strict' ? (AFTER_SHORT.get(policy) ?? null) : HALF_UNTIL_THE_DAY,
    };
  if (policy === 'strict') {
    return nowMs > start - STRICT_NOTHING_HOURS * HOUR_MS
      ? { title: 'No refund if you cancel now', after: null }
      : { title: '50% back if you cancel', after: 'Nothing in the last 48 hours' };
  }
  return { title: '50% back if you cancel', after: 'Until the day of the event' };
}

/** A photo shown whole inside a box: its own shape, as large as the box allows. */
export function fitWhole(
  ratio: number,
  box: { width: number; height: number },
): { width: number; height: number } {
  const width = Math.min(box.width, box.height * ratio);
  return { width: Math.round(width), height: Math.round(width / ratio) };
}
