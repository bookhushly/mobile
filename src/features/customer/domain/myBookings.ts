import type {
  ApartmentBookingRow,
  EventBookingRow,
  HotelBookingRow,
  ReceivedGroup,
} from '@/features/customer/schemas/bookings';
import { moneyBack, type MoneyBack } from '@/features/customer/domain/moneyBack';
import { serverThumb, thumbnailUrl } from '@/features/customer/domain/thumbnail';
import { CHECKOUT_PAYMENTS_ENABLED } from '@/shared/config/features';
import {
  daysBetween,
  hour12,
  lagosTime,
  shortDate,
  stayRange,
  type IsoDate,
} from '@/shared/lib/lagosDay';

export type BookingKind = 'event' | 'hotel' | 'apartment';
export type ChipTone = 'success' | 'warning' | 'danger' | 'neutral' | 'info';
export type When = 'today' | 'upcoming' | 'past';
export type MyBooking = {
  kind: BookingKind;
  id: string;
  /** null when RLS hides the listing, hotel or apartment (C4). */
  title: string | null;
  place: string | null;
  start: IsoDate;
  /** Events: the same day as `start`. */
  end: IsoDate;
  /** 'HH:MM': event start, or the hotel/apartment check-in time. */
  time: string | null;
  status: string;
  tone: ChipTone;
  paid: boolean;
  /** What was refunded. Optional: not kept offline, where nothing refunded is listed. */
  back?: MoneyBack;
  /** Unpaid, not cancelled or refunded, and not over yet. */
  pending: boolean;
  when: When;
  next: string;
  imageUrl: string | null;
  /**
   * A 256-wide copy of `imageUrl` for small rows (web PR 262): the server's when it is ours, else
   * built the web's way (the original for hosts the web can't resize). Optional: older wallets.
   */
  thumbUrl?: string | null;
  createdAt: string | null;
  /** The listing, hotel or apartment booked, when RLS shows it ("Book again", P21). Not kept offline. */
  listingId?: string | null;
  /** Event tickets a friend sent me; null for my own bookings. Not kept offline. */
  received?: { fromName: string } | null;
};

/** P21: with in-app payment on, the details offer Pay now; otherwise the website. */
/** The newest bookings of each kind the database read returns. */
export const BOOKINGS_LIMIT = 50;

const payNext = () =>
  CHECKOUT_PAYMENTS_ENABLED ? 'Finish paying to confirm' : 'Finish paying on bookhushly.com';
const PROCESSING_NEXT = 'Payment received — your tickets are on the way';
const HHMM = /^([01]\d|2[0-3]):([0-5]\d)(:[0-5]\d)?$/;

// C5 status words and their chip tones.
type Word =
  | 'Pending payment'
  | 'Not paid'
  | 'Processing'
  | 'Confirmed'
  | 'Completed'
  | 'Cancelled'
  | 'Checked in'
  | 'Checked out'
  | 'No-show'
  | 'Refunded';
function toneOf(w: Word): ChipTone {
  switch (w) {
    case 'Confirmed':
      return 'success';
    case 'Pending payment':
      return 'warning';
    case 'Checked in':
    case 'Processing':
      return 'info';
    case 'Not paid':
    case 'Completed':
    case 'Cancelled':
    case 'Checked out':
    case 'No-show':
    case 'Refunded':
      return 'neutral';
  }
}

/**
 * The status to show. The database says `refunded` before the money has moved, so the word is only
 * "Refunded" once an amount is recorded, as on the booking's own page.
 */
export function shownStatus(b: Pick<MyBooking, 'status' | 'back'>): string {
  if (b.status !== 'Refunded') return b.status;
  if (b.back === 'unconfirmed') return 'Refund not confirmed';
  return b.back === 'part' ? 'Partly refunded' : b.status;
}

function hhmm(t: string | null): string | null {
  if (t === null) return null;
  const m = HHMM.exec(t);
  return m === null ? null : `${m[1] ?? ''}:${m[2] ?? ''}`;
}

export function clockLabel(t: string | null): string | null {
  const v = hhmm(t);
  if (v === null) return null;
  return hour12(Number(v.slice(0, 2)), v.slice(3, 5));
}

export function kindWord(k: BookingKind): string {
  switch (k) {
    case 'event':
      return 'Event';
    case 'hotel':
      return 'Hotel stay';
    case 'apartment':
      return 'Apartment stay';
  }
}

function joinPlace(parts: readonly (string | null | undefined)[]): string | null {
  const s = parts.filter((p): p is string => typeof p === 'string' && p.trim() !== '').join(', ');
  return s === '' ? null : s;
}

// Only https images are loaded (no http, file:, data: or other schemes from listing data).
function firstUrl(urls: readonly string[] | null | undefined): string | null {
  return urls?.find((u) => /^https:\/\/[^/]/i.test(u)) ?? null;
}

// The server's `thumbnail_url` when it checks out, else the same URL built here.
function rowThumb(server: string | null | undefined, image: string | null): string | null {
  return serverThumb(server, image) ?? thumbnailUrl(image);
}

function withTime(head: string, time: string | null, joiner: string): string {
  const label = clockLabel(time);
  return label === null ? head : `${head}${joiner}${label}`;
}

function byDates(start: IsoDate, end: IsoDate, today: IsoDate): When {
  if (daysBetween(today, end) < 0) return 'past';
  return daysBetween(today, start) <= 0 ? 'today' : 'upcoming';
}

// A booking that was never paid and is over isn't a request to pay (C5 + review ruling).
function settle(word: Word, when: When): Word {
  return word === 'Pending payment' && when === 'past' ? 'Not paid' : word;
}

const checkOut = (end: IsoDate, today: IsoDate): string =>
  daysBetween(today, end) <= 0 ? 'Check-out today' : `Check-out ${shortDate(end)}`;

/** What is next for a paid booking that is on or coming up, as of `today`. */
export function comingLine(
  b: { kind: BookingKind; start: IsoDate; end: IsoDate; time: string | null; inHouse: boolean },
  when: When,
  today: IsoDate,
): string {
  const begun = daysBetween(today, b.start) < 0;
  if (b.kind === 'event') {
    // Past the first day, its start time is no longer when anything happens.
    if (begun) return 'Continues today';
    return withTime(when === 'today' ? 'Today' : shortDate(b.start), b.time, ' · ');
  }
  // In the room, or check-in day has gone by: what's left is the check-out.
  if (b.inHouse || begun) return checkOut(b.end, today);
  const head = b.start === today ? 'Check-in today' : `Check-in ${shortDate(b.start)}`;
  return withTime(head, b.time, ' from ');
}

export function fromEvent(row: EventBookingRow, today: IsoDate): MyBooking {
  const l = row.listing;
  // `event_date` is a `timestamp` ("2026-10-18T00:00:00"); `event_time` a Lagos-meant instant.
  const start = l?.event_date ? l.event_date.slice(0, 10) : row.booking_date;
  // Multi-day events run to `event_end_date`; ignore one before the start.
  const endRaw = l?.event_end_date ? l.event_end_date.slice(0, 10) : start;
  const end = daysBetween(start, endRaw) > 0 ? endRaw : start;
  const fromListing = l?.event_time ? lagosTime(l.event_time) : '';
  const time = fromListing !== '' ? fromListing : hhmm(row.booking_time);

  const paid = row.payment_status === 'completed';
  const base: Word =
    row.status === 'cancelled'
      ? 'Cancelled'
      : row.payment_status === 'refunded'
        ? 'Refunded'
        : row.status === 'completed'
          ? 'Completed'
          : !paid
            ? 'Pending payment'
            : row.status === 'confirmed'
              ? 'Confirmed'
              : // Paid but the booking is still `pending`/null: the webhook hasn't confirmed it yet.
                'Processing';
  const over = base === 'Cancelled' || base === 'Refunded' || base === 'Completed';
  const when: When = over ? 'past' : byDates(start, end, today);
  const word = settle(base, when);
  const pending = word === 'Pending payment';

  let next: string;
  if (word === 'Cancelled') next = 'Cancelled';
  else if (when === 'past') {
    next = (row.tickets ?? []).some((t) => t.checked_in_at !== null)
      ? 'Attended'
      : shortDate(start);
  } else if (pending) next = payNext();
  else if (word === 'Processing') next = PROCESSING_NEXT;
  else next = comingLine({ kind: 'event', start, end, time, inHouse: false }, when, today);

  return {
    kind: 'event',
    id: row.id,
    title: l?.title ?? null,
    place: joinPlace([l?.location]),
    start,
    end,
    time,
    status: word,
    tone: toneOf(word),
    paid,
    back: moneyBack(row),
    pending,
    when,
    next,
    imageUrl: firstUrl(l?.media_urls),
    thumbUrl: rowThumb(l?.thumbnail_url, firstUrl(l?.media_urls)),
    createdAt: row.created_at,
    listingId: l?.id ?? null,
    received: null,
  };
}

/**
 * One `received_tickets` group as the event booking it is read as: paid and confirmed, minus
 * everything about the payment. Nothing of the buyer is in it.
 */
export function receivedAsEvent(g: ReceivedGroup): EventBookingRow {
  const l = g.listing;
  return {
    id: g.booking_id,
    status: 'confirmed',
    payment_status: 'completed',
    total_amount: null,
    booking_date: l.event_date.slice(0, 10),
    booking_time: null,
    guests: null,
    ticket_details: null,
    seat_assignments: null,
    created_at: null,
    listing: {
      id: l.id,
      title: l.title,
      location: l.location,
      media_urls: l.image === null ? null : [l.image],
      event_date: l.event_date,
      event_end_date: l.event_end_date ?? null,
      event_time: l.event_time,
      require_dynamic_ticket: l.require_dynamic_ticket,
      thumbnail_url: l.thumbnail_url ?? null,
    },
    tickets: g.tickets,
  };
}

/** Who sent it: the buyer's name only; empty when the server has none (the UI words it). */
export function receivedFromName(g: ReceivedGroup): string {
  return g.from_name?.trim() ?? '';
}

/** One `received_tickets` group as a booking; the buyer shows as their name only. */
export function fromReceived(g: ReceivedGroup, today: IsoDate): MyBooking {
  return {
    ...fromEvent(receivedAsEvent(g), today),
    received: { fromName: receivedFromName(g) },
  };
}

type Stay = {
  kind: 'hotel' | 'apartment';
  id: string;
  title: string | null;
  place: string | null;
  start: IsoDate;
  end: IsoDate;
  checkInTime: string | null;
  imageUrl: string | null;
  thumbUrl: string | null;
  createdAt: string | null;
  listingId: string | null;
  paid: boolean;
  back: MoneyBack;
  /** Booking-level word before the payment rule; null = confirmed-like. */
  terminal: 'Cancelled' | 'Checked out' | 'No-show' | 'Refunded' | null;
  inHouse: boolean;
};

function fromStay(s: Stay, today: IsoDate): MyBooking {
  const base: Word =
    s.terminal ?? (s.inHouse ? 'Checked in' : s.paid ? 'Confirmed' : 'Pending payment');
  // Past once the check-out date has gone, even if the desk never recorded the check-out.
  // An early arrival checked in before its check-in date is still today.
  let when: When;
  if (s.terminal !== null) when = 'past';
  else if (s.inHouse && daysBetween(today, s.end) >= 0) when = 'today';
  else when = byDates(s.start, s.end, today);
  const word = settle(base, when);
  const pending = word === 'Pending payment';

  let next: string;
  if (word === 'Cancelled') next = 'Cancelled';
  else if (word === 'Checked out') next = `Stayed ${stayRange(s.start, s.end)}`;
  else if (when === 'past') next = stayRange(s.start, s.end);
  else if (pending) next = payNext();
  else next = comingLine({ ...s, time: hhmm(s.checkInTime) }, when, today);

  return {
    kind: s.kind,
    id: s.id,
    title: s.title,
    place: s.place,
    start: s.start,
    end: s.end,
    time: hhmm(s.checkInTime),
    status: word,
    tone: toneOf(word),
    paid: s.paid,
    back: s.back,
    pending,
    when,
    next,
    imageUrl: s.imageUrl,
    thumbUrl: s.thumbUrl,
    createdAt: s.createdAt,
    listingId: s.listingId,
  };
}

export function fromHotel(row: HotelBookingRow, today: IsoDate): MyBooking {
  const h = row.hotel;
  const st = row.booking_status;
  return fromStay(
    {
      kind: 'hotel',
      id: row.id,
      title: h?.name ?? null,
      place: joinPlace([h?.city, h?.state]),
      start: row.check_in_date,
      end: row.check_out_date,
      checkInTime: h?.check_in_time ?? null,
      imageUrl: firstUrl(h?.image_urls),
      thumbUrl: rowThumb(h?.thumbnail_url, firstUrl(h?.image_urls)),
      createdAt: row.created_at,
      listingId: h?.id ?? null,
      paid: row.payment_status === 'completed',
      back: moneyBack(row),
      terminal:
        st === 'cancelled'
          ? 'Cancelled'
          : st === 'checked_out' || st === 'completed'
            ? 'Checked out'
            : row.payment_status === 'refunded'
              ? 'Refunded'
              : null,
      // Legacy rows have no status; the receptionist desk reads `checked_in` then.
      inHouse: st === 'checked_in' || (st === null && row.checked_in === true),
    },
    today,
  );
}

export function fromApartment(row: ApartmentBookingRow, today: IsoDate): MyBooking {
  const a = row.apartment;
  const st = row.booking_status;
  const refunded = row.payment_status === 'refunded' || row.payment_status === 'partially_refunded';
  return fromStay(
    {
      kind: 'apartment',
      id: row.id,
      title: a?.name ?? null,
      place: joinPlace([a?.area, a?.city]),
      start: row.check_in_date,
      end: row.check_out_date,
      checkInTime: a?.check_in_time ?? null,
      imageUrl: firstUrl(a?.image_urls),
      thumbUrl: rowThumb(a?.thumbnail_url, firstUrl(a?.image_urls)),
      createdAt: row.created_at,
      listingId: a?.id ?? null,
      paid: row.payment_status === 'paid',
      back: moneyBack(row),
      terminal:
        st === 'cancelled'
          ? 'Cancelled'
          : st === 'no_show'
            ? 'No-show'
            : st === 'checked_out' || st === 'completed'
              ? 'Checked out'
              : refunded
                ? 'Refunded'
                : null,
      inHouse: st === 'checked_in',
    },
    today,
  );
}

function cmp(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

// Order of creation, either way; a missing created_at always sorts last.
function byCreated(a: string | null, b: string | null, dir: 1 | -1): number {
  if (a === null || b === null) return a === b ? 0 : a === null ? 1 : -1;
  return dir * cmp(a, b);
}

function ascending(a: MyBooking, b: MyBooking): number {
  return (
    cmp(a.start, b.start) ||
    // Untimed sorts after timed on the same day.
    cmp(a.time ?? '99:99', b.time ?? '99:99') ||
    byCreated(a.createdAt, b.createdAt, 1)
  );
}

export function splitBookings(all: readonly MyBooking[]): {
  today: MyBooking[];
  upcoming: MyBooking[];
  past: MyBooking[];
} {
  const today = all.filter((b) => b.when === 'today').sort(ascending);
  const upcoming = all.filter((b) => b.when === 'upcoming').sort(ascending);
  const past = all
    .filter((b) => b.when === 'past')
    .sort((a, b) => cmp(b.start, a.start) || byCreated(a.createdAt, b.createdAt, -1));
  return { today, upcoming, past };
}
