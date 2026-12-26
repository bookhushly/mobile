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
  /** What was refunded; absent for tickets a friend sent. */
  back?: MoneyBack;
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

function overHeading(status: string, back: MoneyBack): string {
  switch (status) {
    case 'Cancelled':
      return 'This booking was cancelled';
    case 'Refunded':
      if (back === 'unconfirmed') return 'We can’t confirm this refund yet';
      return back === 'part' ? 'This booking was partly refunded' : 'This booking was refunded';
    case 'No-show':
      return 'This stay was marked as a no-show';
    default:
      return 'This booking wasn’t paid for';
  }
}
const OVER = new Set(['Cancelled', 'Refunded', 'No-show', 'Not paid']);

/** It is over: what is known about the money, and nothing that isn't. */
function overSub(b: MyBooking, back: MoneyBack | undefined): string | null {
  if (back === 'unconfirmed') return 'If the money hasn’t reached you, chat with Nora.';
  return b.status === 'Cancelled' && b.paid && back === 'none'
    ? 'We have no refund on record for it.'
    : null;
}

function starting(b: MyBooking, f: Facts, tomorrow: boolean): string | null {
  const at = clockLabel(b.time);
  if (b.kind === 'event') {
    if (at === null) return null;
    // `time` is Lagos wall time (UTC+1, no DST).
    const begins = Date.parse(`${b.start}T${b.time ?? ''}:00+01:00`);
    return f.nowMs !== undefined && begins <= f.nowMs
      ? `It started at ${at}.`
      : `It starts at ${at}.`;
  }
  const nights = nightsOf(daysBetween(b.start, b.end));
  const stay = at === null ? `${nights}.` : `${nights}. Check-in is from ${at}.`;
  // Only the day itself needs the code, and only when there is one to show.
  return f.hasCode === true && !tomorrow ? `${stay} Show your code at the front desk.` : stay;
}

function choseHeading(b: MyBooking, name: string | null, nights: string): string {
  if (b.kind === 'event') {
    if (b.title === null)
      return name === null ? 'You chose this event' : `${name}, you chose this event`;
    return name === null ? `You chose ${b.title}` : `${name}, you chose ${b.title}`;
  }
  if (b.title === null)
    return name === null ? `You chose ${nights}` : `${name}, you chose ${nights}`;
  return name === null
    ? `You chose ${nights} at ${b.title}`
    : `${name}, you chose ${nights} at ${b.title}`;
}

function goingHeading(b: MyBooking, name: string | null, nights: string): string {
  if (b.kind === 'event') {
    if (b.title === null) return name === null ? 'You’re going' : `${name}, you’re going`;
    return name === null ? `You’re going to ${b.title}` : `${name}, you’re going to ${b.title}`;
  }
  if (b.title === null)
    return name === null
      ? `You’re spending ${nights} away`
      : `${name}, you’re spending ${nights} away`;
  return name === null
    ? `You’re spending ${nights} at ${b.title}`
    : `${name}, you’re spending ${nights} at ${b.title}`;
}

function howWasIt(b: MyBooking, name: string | null, nights: number): string {
  if (b.kind === 'event') return name === null ? 'How was it?' : `How was it, ${name}?`;
  if (nights === 7) return name === null ? 'How was your week?' : `How was your week, ${name}?`;
  return name === null ? 'How was your stay?' : `How was your stay, ${name}?`;
}

/** What the card at the top of a booking says today. */
export function bookingMoment(b: MyBooking, f: Facts): Moment {
  const { today, firstName: name } = f;
  if (OVER.has(b.status))
    return {
      stage: 'over',
      heading: overHeading(b.status, f.back ?? 'none'),
      sub: overSub(b, f.back),
    };
  const stay = b.kind !== 'event';
  const nights = daysBetween(b.start, b.end);
  // The status, the banner and the payment row already say it isn't paid for: this says what it is.
  if (b.pending)
    return { stage: 'unsettled', heading: choseHeading(b, name, nightsOf(nights)), sub: null };
  const going = goingHeading(b, name, nightsOf(nights));
  if (b.when === 'past')
    return {
      stage: 'after',
      heading: howWasIt(b, name, nights),
      sub: null,
    };
  if (b.status === 'Processing')
    return {
      stage: 'unsettled',
      heading: going,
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
        heading: name === null ? 'Check-out is today' : `Check-out is today, ${name}`,
        sub: by === null ? null : `By ${by}.`,
      };
    return {
      stage: 'during',
      // Which night it is only when the desk checked them in; otherwise just the date.
      heading: inside
        ? `Night ${String(Math.min(nights, Math.max(1, 1 - days)))} of ${String(nights)}`
        : `Your stay started on ${shortDate(b.start)}`,
      sub:
        by === null
          ? `Check-out is ${shortDate(b.end)}.`
          : `Check-out is ${shortDate(b.end)}, by ${by}.`,
    };
  }
  if (days < 0) return { stage: 'during', heading: `It runs until ${shortDate(b.end)}`, sub: null };
  if (days === 0)
    return {
      stage: 'today',
      heading: name === null ? 'Today’s the day' : `Today’s the day, ${name}`,
      sub: starting(b, f, false),
    };
  if (days === 1)
    return {
      stage: 'tomorrow',
      heading: name === null ? 'See you tomorrow' : `See you tomorrow, ${name}`,
      sub: starting(b, f, true),
    };
  return {
    stage: 'before',
    heading: going,
    sub: stay
      ? 'You’re all set. Nothing to do until check-in.'
      : 'You’re all set. Nothing to do until the day.',
  };
}

/** Which icon and colour the status on the photo takes. */
export type StatusMark =
  'done' | 'waiting' | 'inside' | 'past' | 'cancelled' | 'refunded' | 'closed';
/** What went back; `unconfirmed`: the status says so but no amount was recorded. */
export type MoneyBack = 'full' | 'part' | 'unconfirmed' | 'none';
export type StatusLine = { word: string; detail: string | null; mark: StatusMark };

const dayMonth = (d: IsoDate) => {
  const { day, month } = dayParts(d);
  return `${day} ${month}`;
};

const REFUND_DETAIL: Record<MoneyBack, string | null> = {
  full: 'refunded',
  part: 'partly refunded',
  unconfirmed: 'refund not confirmed',
  none: null,
};

/** The status on the photo: "Confirmed · in 29 days"; `back`: what was refunded. */
export function statusLine(b: MyBooking, today: IsoDate, back: MoneyBack = 'none'): StatusLine {
  const left = daysBetween(today, b.end);
  if (b.pending) return { word: 'Not confirmed yet', detail: null, mark: 'waiting' };
  switch (b.status) {
    case 'Cancelled':
      return {
        word: b.status,
        detail: REFUND_DETAIL[back],
        mark: 'cancelled',
      };
    case 'Refunded':
      return {
        word:
          back === 'part'
            ? 'Partly refunded'
            : back === 'unconfirmed'
              ? 'Refund not confirmed'
              : b.status,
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
