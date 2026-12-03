import {
  dayParts,
  daysBetween,
  lagosTime,
  lagosToday,
  shortDate,
  type IsoDate,
} from '@/shared/lib/lagosDay';

// Hotels, apartments and events (plan slice 7). Statuses are the web's own; the apartment moves
// are the web route's (`lib/vendor/apartment-booking-status.js`).

export type StayStatus = 'pending' | 'confirmed' | 'checked_in' | 'checked_out' | 'cancelled';

export type ListingBooking = {
  id: string;
  kind: 'hotel' | 'apartment';
  guest: string;
  /** The room type or apartment booked. */
  unit: string;
  checkIn: IsoDate;
  checkOut: IsoDate;
  guests: number;
  total: number;
  status: StayStatus;
  /** Hotels may take payment at the desk; that decides check-in. */
  payment: 'paid' | 'payAtHotel' | 'unpaid';
  /**
   * Only right after the vendor cancels a paid stay (web #249): the guest's refund is on its way, or
   * it failed and Bookhushly is finishing it by hand.
   */
  refund?: 'onItsWay' | 'beingFinished';
};

export function staySummary(
  list: readonly ListingBooking[],
  today: IsoDate,
): { arriving: number; arrived: number; leaving: number; toConfirm: number } {
  let arriving = 0;
  let arrived = 0;
  let leaving = 0;
  let toConfirm = 0;
  for (const x of list) {
    if (x.status === 'pending') toConfirm++;
    if (x.status === 'cancelled') continue;
    if (x.checkIn === today && (x.status === 'confirmed' || x.status === 'checked_in')) {
      arriving++;
      if (x.status === 'checked_in') arrived++;
    }
    if (x.checkOut === today && x.status === 'checked_in') leaving++;
  }
  return { arriving, arrived, leaving, toConfirm };
}

export type BookingTab = 'toConfirm' | 'upcoming' | 'staying' | 'past';

export function splitBookings(
  list: readonly ListingBooking[],
  today: IsoDate,
): Record<BookingTab, ListingBooking[]> {
  const out: Record<BookingTab, ListingBooking[]> = {
    toConfirm: [],
    upcoming: [],
    staying: [],
    past: [],
  };
  for (const x of list) {
    if (x.status === 'pending') out.toConfirm.push(x);
    else if (x.status === 'confirmed' && x.checkOut >= today) out.upcoming.push(x);
    else if (x.status === 'checked_in') out.staying.push(x);
    else out.past.push(x);
  }
  const byIn = (a: ListingBooking, c: ListingBooking) => a.checkIn.localeCompare(c.checkIn);
  out.toConfirm.sort(byIn);
  out.upcoming.sort(byIn);
  out.staying.sort(byIn);
  return out;
}

/** What a vendor may do to an apartment booking next. Hotel stays move at the front desk. */
export function apartmentMoves(x: ListingBooking): StayStatus[] {
  if (x.kind !== 'apartment') return [];
  switch (x.status) {
    case 'pending':
      return ['confirmed', 'cancelled'];
    case 'confirmed':
      return ['checked_in', 'cancelled'];
    case 'checked_in':
      return ['checked_out'];
    case 'checked_out':
    case 'cancelled':
      return [];
  }
}

const plural = (n: number, one: string, many: string) => `${String(n)} ${n === 1 ? one : many}`;

/** The pieces of a stay, for screens that show only some of them. */
export function stayParts(x: ListingBooking): { dates: string; nights: string; guests: string } {
  const a = dayParts(x.checkIn);
  const z = dayParts(x.checkOut);
  return {
    dates:
      a.month === z.month
        ? `${a.weekday} ${a.day} – ${z.weekday} ${z.day} ${z.month}`
        : `${a.weekday} ${a.day} ${a.month} – ${z.weekday} ${z.day} ${z.month}`,
    nights: plural(daysBetween(x.checkIn, x.checkOut), 'night', 'nights'),
    guests: plural(x.guests, 'guest', 'guests'),
  };
}

/** "Sat 5 – Tue 8 Dec · 3 nights · 4 guests". */
export function bookingLine(x: ListingBooking): string {
  const p = stayParts(x);
  return `${p.dates} · ${p.nights} · ${p.guests}`;
}

export type VendorEvent = {
  id: string;
  title: string;
  /** ISO instant; null while the event has no date. */
  startsAt: string | null;
  /** False when only the day is set (`startsAt` is then its midnight in Lagos). */
  timeKnown: boolean;
  /** The web route doesn't send it; null hides the line. */
  venue: string | null;
  /** The web's status; draft and inactive events are never "next". Null from sample data. */
  status: 'live' | 'draft' | 'inactive' | 'ended' | null;
  /** The last day of a multi-day event (Lagos), or null. */
  endsOn: IsoDate | null;
  /** Null when the event has no ticket limit. */
  capacity: number | null;
  sold: number;
  tickets: { name: string; sold: number; capacity: number | null }[];
  soldThisWeek: number;
  salesThisWeek: number;
};

/** Still to happen: after now, or (when only the day is known) today or later in Lagos. */
export function isUpcoming(e: VendorEvent, nowMs: number): boolean {
  if (e.startsAt === null) return false;
  const t = Date.parse(e.startsAt);
  if (!Number.isFinite(t)) return false;
  // A multi-day event is still on until its last day is over.
  if (e.endsOn !== null && e.endsOn >= lagosToday(nowMs)) return true;
  return e.timeKnown ? t > nowMs : lagosToday(t) >= lagosToday(nowMs);
}

/** "Sun 29 Nov, 7:30 pm", or the day alone when no time is set. */
export function eventWhen(e: VendorEvent): string {
  if (e.startsAt === null) return 'Date not set';
  const day = shortDate(lagosToday(Date.parse(e.startsAt)));
  return e.timeKnown ? `${day}, ${lagosTime(e.startsAt)}` : day;
}

const startMs = (e: VendorEvent) => (e.startsAt === null ? Infinity : Date.parse(e.startsAt));

/** The soonest event still to start. */
export function nextEvent(events: readonly VendorEvent[], nowMs: number): VendorEvent | null {
  let best: VendorEvent | null = null;
  for (const e of events) {
    const onSale = e.status !== 'draft' && e.status !== 'inactive';
    if (onSale && isUpcoming(e, nowMs) && (best === null || startMs(e) < startMs(best))) best = e;
  }
  return best;
}

export function ticketsLine(e: VendorEvent): string {
  if (e.capacity === null) return `${String(e.sold)} sold`;
  if (e.sold >= e.capacity) return `Sold out · ${String(e.capacity)} tickets`;
  return `${String(e.sold)} of ${String(e.capacity)} sold`;
}
