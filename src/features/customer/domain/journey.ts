import {
  clockLabel,
  kindWord,
  shownStatus,
  type MyBooking,
} from '@/features/customer/domain/myBookings';
import {
  dayParts,
  daysBetween,
  lagosToday,
  MONTHS_LONG,
  stayRange,
  type IsoDate,
} from '@/shared/lib/lagosDay';

/** A trip that happened: paid, and not called off. */
const DONE = new Set(['Confirmed', 'Completed', 'Checked in', 'Checked out']);
/** A trip still to come: paid (or being confirmed), and not called off. */
const LIVE = new Set(['Confirmed', 'Processing', 'Checked in']);
/** The card shows this many stamps: the newest done ones, then the next trip. */
const STAMPS = 3;

export type Stamp = {
  booking: MyBooking;
  label: string;
  /** "Nov 2026" for a done trip; "22 Jan" or "Today" for the next one. */
  date: string;
  next: boolean;
};

export type Journey = {
  /** Trips done plus trips coming up. */
  count: number;
  /** "October 2026": the month of the oldest counted booking, in Lagos; null when none is dated. */
  since: string | null;
  /** Oldest first, the next trip last. */
  stamps: Stamp[];
  next: MyBooking | null;
  /** The Account cover: the next trip's photo, else the newest done one's. */
  cover: string | null;
};

type Lists = {
  today: readonly MyBooking[];
  upcoming: readonly MyBooking[];
  /** Newest first, as `splitBookings` gives it. */
  past: readonly MyBooking[];
};

function stampDate(b: MyBooking, next: boolean): string {
  if (next && b.when === 'today') return 'Today';
  const { day, month } = dayParts(b.start);
  return next ? `${day} ${month}` : `${month} ${b.start.slice(0, 4)}`;
}

function sinceOf(counted: readonly MyBooking[]): string | null {
  let oldest: number | null = null;
  for (const b of counted) {
    const at = b.createdAt === null ? NaN : Date.parse(b.createdAt);
    if (!Number.isNaN(at) && (oldest === null || at < oldest)) oldest = at;
  }
  if (oldest === null) return null;
  const d = lagosToday(oldest);
  return `${MONTHS_LONG[Number(d.slice(5, 7)) - 1] ?? ''} ${d.slice(0, 4)}`;
}

// Account, "Your journey so far" (owner, 2026-12-25, M2): the places they have been, from their own
// bookings only. Nothing is counted that didn't happen or isn't paid for.
export function journey(lists: Lists): Journey | null {
  const done = lists.past.filter((b) => b.paid && DONE.has(b.status));
  const live = [...lists.today, ...lists.upcoming].filter((b) => b.paid && LIVE.has(b.status));
  const counted = [...done, ...live];
  if (counted.length === 0) return null;
  const next = live[0] ?? null;
  const shownDone = done.slice(0, next === null ? STAMPS : STAMPS - 1).reverse();
  const stamp = (b: MyBooking, isNext: boolean): Stamp => ({
    booking: b,
    label: b.title ?? b.place ?? kindWord(b.kind),
    date: stampDate(b, isNext),
    next: isNext,
  });
  const stamps = [...shownDone.map((b) => stamp(b, false)), ...(next ? [stamp(next, true)] : [])];
  const cover = [next, ...done].find((b) => b?.imageUrl != null)?.imageUrl ?? null;
  return { count: counted.length, since: sinceOf(counted), stamps, next, cover };
}

/**
 * The booking card's tag (owner, 2026-12-25: "in how many days" is the useful part): "Today",
 * "Tomorrow", "In 28 days"; a past booking keeps its status word.
 */
export function countdown(b: MyBooking, today: IsoDate): string {
  if (b.when === 'past') return shownStatus(b);
  const days = daysBetween(today, b.start);
  if (b.when === 'today' || days <= 0) return 'Today';
  return days === 1 ? 'Tomorrow' : `In ${String(days)} days`;
}

/** The card's one line: a stay's dates and nights ("22–29 Jan · 7 nights"), an event's time and place. */
export function whenLine(b: MyBooking): string {
  const nights = daysBetween(b.start, b.end);
  if (b.kind !== 'event' && nights > 0)
    return `${stayRange(b.start, b.end)} · ${String(nights)} ${nights === 1 ? 'night' : 'nights'}`;
  const { weekday, day, month } = dayParts(b.start);
  return [`${weekday} ${day} ${month}`, clockLabel(b.time), b.place]
    .filter((s): s is string => s !== null && s !== '')
    .join(' · ');
}
