import { clockLabel, type MyBooking } from '@/features/customer/domain/myBookings';
import { dayParts, daysBetween, shortDate, type IsoDate } from '@/shared/lib/lagosDay';

// The booking page speaks to the person and changes as the day gets closer (owner, 2026-12-26,
// Booking details A). Pure: the words only; the screen chooses the buttons from `stage`.

/** `unsettled`: not confirmed yet. `over`: cancelled, refunded, missed or never paid. */
export type Stage = 'unsettled' | 'before' | 'tomorrow' | 'today' | 'during' | 'after' | 'over';
export type Moment = { stage: Stage; heading: string; sub: string | null };

type Facts = {
  today: IsoDate;
  firstName: string | null;
  checkOutTime?: string | null;
  /** The server clock: an event that has started is not "starts at". */
  nowMs?: number;
  /** There is a check-in code on the page to show. */
  hasCode?: boolean;
  /** Less than the total went back. */
  partRefund?: boolean;
  /** Cancelled after paying, with no refund on record. */
  unrefunded?: boolean;
};

/** The first word of a saved name; an email or nothing isn't a name to greet with. */
export function firstNameOf(name: string | null | undefined): string | null {
  const first = (name ?? '').trim().split(/\s+/)[0] ?? '';
  return first === '' || first.includes('@') ? null : first;
}

const WORDS = [
  'One',
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
  'Ten',
  'Eleven',
  'Twelve',
];

/** "Six guests"; figures past twelve; null when the number isn't known. */
export function guestsInWords(n: number | null): string | null {
  if (n === null || n <= 0) return null;
  return `${WORDS[n - 1] ?? String(n)} ${n === 1 ? 'guest' : 'guests'}`;
}

const nightsOf = (n: number) => `${String(n)} ${n === 1 ? 'night' : 'nights'}`;

/** "Ada, you’re…" or, without a name, "You’re…". */
function opening(name: string | null, rest: string): string {
  return name === null ? `${rest.charAt(0).toUpperCase()}${rest.slice(1)}` : `${name}, ${rest}`;
}
const closing = (name: string | null, head: string, end = '') =>
  `${head}${name === null ? '' : `, ${name}`}${end}`;

function overHeading(status: string, part: boolean): string {
  switch (status) {
    case 'Cancelled':
      return 'This booking was cancelled';
    case 'Refunded':
      return part ? 'This booking was partly refunded' : 'This booking was refunded';
    case 'No-show':
      return 'This stay was marked as a no-show';
    default:
      return 'This booking wasn’t paid for';
  }
}
const OVER = new Set(['Cancelled', 'Refunded', 'No-show', 'Not paid']);

function starting(b: MyBooking, f: Facts, tomorrow: boolean): string | null {
  const at = clockLabel(b.time);
  if (b.kind === 'event') {
    if (at === null) return null;
    // `time` is Lagos wall time (UTC+1, no DST).
    const begins = Date.parse(`${b.start}T${b.time ?? ''}:00+01:00`);
    const begun = f.nowMs !== undefined && begins <= f.nowMs;
    return `It ${begun ? 'started' : 'starts'} at ${at}.`;
  }
  const words = [`${nightsOf(daysBetween(b.start, b.end))}.`];
  if (at !== null) words.push(`Check-in is from ${at}.`);
  // Only the day itself needs the code, and only when there is one to show.
  if (f.hasCode === true && !tomorrow) words.push('Show your code at the front desk.');
  return words.join(' ');
}

/** What the card at the top of a booking says today. */
export function bookingMoment(b: MyBooking, f: Facts): Moment {
  const { today, firstName: name } = f;
  if (OVER.has(b.status))
    return {
      stage: 'over',
      heading: overHeading(b.status, f.partRefund === true),
      sub:
        b.status === 'Cancelled' && f.unrefunded === true
          ? 'We have no refund on record for it. If you expected one, chat with Nora.'
          : null,
    };
  const stay = b.kind !== 'event';
  const nights = daysBetween(b.start, b.end);
  // The status, the banner and the payment row already say it isn't paid for: this says what it is.
  if (b.pending) {
    const what = stay
      ? `${nightsOf(nights)}${b.title === null ? '' : ` at ${b.title}`}`
      : (b.title ?? 'this event');
    return { stage: 'unsettled', heading: opening(name, `you chose ${what}`), sub: null };
  }
  const going = stay
    ? `you’re spending ${nightsOf(nights)} ${b.title === null ? 'away' : `at ${b.title}`}`
    : b.title === null
      ? 'you’re going'
      : `you’re going to ${b.title}`;
  if (b.when === 'past')
    return {
      stage: 'after',
      heading: closing(
        name,
        stay ? (nights === 7 ? 'How was your week' : 'How was your stay') : 'How was it',
        '?',
      ),
      sub: null,
    };
  if (b.status === 'Processing')
    return {
      stage: 'unsettled',
      heading: opening(name, going),
      sub: 'Your payment is in. We’re confirming your booking.',
    };
  const inside = b.status === 'Checked in';
  const days = daysBetween(today, b.start);
  if (stay && (inside || days < 0)) {
    const by = clockLabel(f.checkOutTime ?? null);
    const left = daysBetween(today, b.end);
    if (left <= 0)
      return {
        stage: 'during',
        heading: closing(name, 'Check-out is today'),
        sub: by === null ? null : `By ${by}.`,
      };
    return {
      stage: 'during',
      // Which night it is only when the desk checked them in; otherwise just the date.
      heading: inside
        ? `Night ${String(Math.min(nights, Math.max(1, 1 - days)))} of ${String(nights)}`
        : `Your stay started on ${shortDate(b.start)}`,
      sub: `Check-out is ${shortDate(b.end)}${by === null ? '' : `, by ${by}`}.`,
    };
  }
  if (days < 0) return { stage: 'during', heading: `It runs until ${shortDate(b.end)}`, sub: null };
  if (days === 0)
    return {
      stage: 'today',
      heading: closing(name, 'Today’s the day'),
      sub: starting(b, f, false),
    };
  if (days === 1)
    return {
      stage: 'tomorrow',
      heading: closing(name, 'See you tomorrow'),
      sub: starting(b, f, true),
    };
  return {
    stage: 'before',
    heading: opening(name, going),
    sub: `You’re all set. Nothing to do until ${stay ? 'check-in' : 'the day'}.`,
  };
}

/** Which icon and colour the status on the photo takes. */
export type StatusMark =
  'done' | 'waiting' | 'inside' | 'past' | 'cancelled' | 'refunded' | 'closed';
/** What went back: all of it, some of it, or nothing. */
export type MoneyBack = 'full' | 'part' | 'none';
export type StatusLine = { word: string; detail: string | null; mark: StatusMark };

const dayMonth = (d: IsoDate) => {
  const { day, month } = dayParts(d);
  return `${day} ${month}`;
};

/** The status on the photo: "Confirmed · in 29 days"; `back`: what was refunded. */
export function statusLine(b: MyBooking, today: IsoDate, back: MoneyBack = 'none'): StatusLine {
  const left = daysBetween(today, b.end);
  if (b.pending) return { word: 'Not confirmed yet', detail: null, mark: 'waiting' };
  switch (b.status) {
    case 'Cancelled':
      return {
        word: b.status,
        detail: back === 'none' ? null : back === 'part' ? 'partly refunded' : 'refunded',
        mark: 'cancelled',
      };
    case 'Refunded':
      return {
        word: back === 'part' ? 'Partly refunded' : b.status,
        detail: null,
        mark: 'refunded',
      };
    // Neither is an error or something to undo, so neither is red.
    case 'No-show':
    case 'Not paid':
      return { word: b.status, detail: null, mark: 'closed' };
    case 'Checked in':
      // The desk never checked them out: the stay is over all the same.
      if (left < 0) return { word: 'Ended', detail: dayMonth(b.end), mark: 'past' };
      return {
        word: b.status,
        detail: left === 0 ? 'check-out today' : `${nightsOf(left)} left`,
        mark: 'inside',
      };
    case 'Processing':
      return { word: b.status, detail: null, mark: 'waiting' };
    case 'Checked out':
    case 'Completed':
      return { word: b.status, detail: dayMonth(b.end), mark: 'past' };
  }
  if (b.when === 'past') return { word: 'Ended', detail: dayMonth(b.end), mark: 'past' };
  const days = daysBetween(today, b.start);
  const detail =
    days < 0
      ? `until ${dayMonth(b.end)}`
      : days === 0
        ? 'today'
        : days === 1
          ? 'tomorrow'
          : `in ${String(days)} days`;
  return { word: b.status, detail, mark: 'done' };
}
