import {
  eventWhen,
  guestsCount,
  guestsLine,
  nightsLabel,
  packagesLine,
} from '@/features/customer/domain/detailText';
import { fromApartment, fromEvent, fromHotel } from '@/features/customer/domain/myBookings';
import type {
  ApartmentBookingRow,
  EventBookingRow,
  HotelBookingRow,
} from '@/features/customer/schemas/bookings';
import type { ServiceCharge } from '@/features/customer/schemas/checkout';
import { daysBetween, isIsoDate, shortDate, stayRange, type IsoDate } from '@/shared/lib/lagosDay';

// Spec §5, P20, P28: the words and numbers on Review and Done. Server numbers only.

export type ReviewKind = 'hotel' | 'apartment' | 'event';
export type BookingRow = EventBookingRow | HotelBookingRow | ApartmentBookingRow;

/** What Review needs from the cached checkout entry (P28). */
export type SummaryEntry = {
  title: string;
  summary: {
    checkIn?: string;
    checkOut?: string;
    guests?: number;
    roomName?: string;
    eventDate?: string;
    tickets?: number;
  };
};

export type ReviewSummary = {
  title: string;
  when: string;
  extra: string | null;
  /** Where it is; null until the booking row has loaded. */
  place: string | null;
  /** The place's first photo, for the summary card; null until the booking row has loaded. */
  image: string | null;
  /** A hotel's or an apartment's dates and party; null for an event, or without real dates. */
  stay: StaySummary | null;
};
export type StaySummary = {
  checkIn: IsoDate;
  checkOut: IsoDate;
  /** "1 night, 2 guests" */
  party: string;
  /** The hotel room they chose. */
  room: string | null;
};

function staySummary(
  from: string | undefined,
  to: string | undefined,
  guests: string | null,
  room: string | null = null,
): StaySummary | null {
  if (from === undefined || to === undefined || !isIsoDate(from) || !isIsoDate(to)) return null;
  const nights = nightsLabel(daysBetween(from, to));
  return {
    checkIn: from,
    checkOut: to,
    party: guests === null ? nights : `${nights}, ${guests}`,
    room,
  };
}

// As the server rounds it (web `lib/payment/pricing.js`): the wallet pays exactly what is shown, so
// one kobo of difference would refuse it every time.
const round2 = (n: number) => Number(n.toFixed(2));

/** The service charge estimate; initialise computes the real one. Null when there is none. */
export function chargeEstimate(
  total: number,
  charge: ServiceCharge['charge'],
): { label: string; amount: number } | null {
  if (charge === null || !charge.enabled) return null;
  const amount =
    charge.charge_type === 'percentage'
      ? round2((total * charge.charge_value) / 100)
      : charge.charge_value;
  if (!Number.isFinite(amount) || amount <= 0) return null;
  const label =
    charge.label !== null && charge.label.trim() !== '' ? charge.label : 'Service charge';
  return { label, amount };
}

export type PriceLine = { label: string; amount: number };

const positive = (n: number | null | undefined): n is number =>
  typeof n === 'number' && Number.isFinite(n) && n > 0;

/**
 * The cached breakdown as lines, or null for the total-only layout (P28). Hotel discounts are
 * already inside `room_total`, so they are a note, never a minus line. An apartment's
 * `discount_amount` (automatic discount plus promo) is subtracted from `subtotal` by the server
 * since web #223, so it is a minus line.
 */
export function priceLines(
  kind: ReviewKind,
  pricing: Readonly<Record<string, number | null>> | null,
): { lines: PriceLine[]; discountIncluded: number | null } | null {
  if (pricing === null || kind === 'event') return null;
  const main = kind === 'hotel' ? pricing.room_total : pricing.subtotal;
  if (typeof main !== 'number' || !Number.isFinite(main)) return null;
  const extras: [string, number | null | undefined][] =
    kind === 'hotel'
      ? [
          ['Breakfast', pricing.breakfast_total],
          ['Airport transfer', pricing.airport_fee],
        ]
      : [
          ['Service fee', pricing.service_fee],
          ['Caution deposit', pricing.caution_deposit],
          ['Airport transfer', pricing.airport_fee],
        ];
  const lines: PriceLine[] = [{ label: kind === 'hotel' ? 'Room' : 'Stay', amount: main }];
  const discount = pricing.discount_amount;
  if (kind === 'apartment' && positive(discount)) {
    lines.push({ label: 'Discount', amount: -discount });
  }
  for (const [label, amount] of extras) if (positive(amount)) lines.push({ label, amount });
  return { lines, discountIncluded: kind === 'hotel' && positive(discount) ? discount : null };
}

function stayWhen(from: string | undefined, to: string | undefined): string {
  if (from === undefined || to === undefined || !isIsoDate(from) || !isIsoDate(to)) return '';
  return `${stayRange(from, to)} · ${nightsLabel(daysBetween(from, to))}`;
}

const join = (parts: readonly (string | null | undefined)[]): string | null => {
  const s = parts.filter((p): p is string => typeof p === 'string' && p !== '').join(' · ');
  return s === '' ? null : s;
};

const ticketsWord = (n: number) => `${String(n)} ${n === 1 ? 'ticket' : 'tickets'}`;

/** Title, dates or event time, and room/guests or tickets: the row first, else the entry. */
export function reviewSummary(
  kind: ReviewKind,
  entry: SummaryEntry | null,
  row: BookingRow | null | undefined,
  today: IsoDate,
): ReviewSummary {
  const s = entry?.summary ?? {};
  const fallbackTitle = entry?.title ?? '';
  if (kind === 'event') {
    if (row != null && 'listing' in row) {
      const b = fromEvent(row, today);
      return {
        stay: null,
        image: b.imageUrl,
        place: b.place,
        title: b.title ?? fallbackTitle,
        when: eventWhen(b.start, b.end, b.time),
        extra:
          packagesLine(row.ticket_details) ??
          (s.tickets !== undefined ? ticketsWord(s.tickets) : null),
      };
    }
    const day = s.eventDate?.slice(0, 10);
    return {
      stay: null,
      image: null,
      place: null,
      title: fallbackTitle,
      when: day !== undefined && isIsoDate(day) ? shortDate(day) : '',
      extra: s.tickets !== undefined && s.tickets > 0 ? ticketsWord(s.tickets) : null,
    };
  }
  const guests = s.guests !== undefined ? guestsCount(s.guests) : null;
  if (row != null && 'hotel' in row) {
    return {
      image: fromHotel(row, today).imageUrl,
      place: fromHotel(row, today).place,
      title: row.hotel?.name ?? fallbackTitle,
      when: stayWhen(row.check_in_date, row.check_out_date),
      extra: join([row.room_type?.name ?? s.roomName, guestsLine(row.adults, row.children)]),
      stay: staySummary(
        row.check_in_date,
        row.check_out_date,
        row.adults === null ? guests : guestsCount(row.adults + (row.children ?? 0)),
        row.room_type?.name ?? s.roomName ?? null,
      ),
    };
  }
  if (row != null && 'apartment' in row) {
    return {
      image: fromApartment(row, today).imageUrl,
      place: fromApartment(row, today).place,
      title: row.apartment?.name ?? fallbackTitle,
      when: stayWhen(row.check_in_date, row.check_out_date),
      extra: guestsCount(row.number_of_guests),
      stay: staySummary(row.check_in_date, row.check_out_date, guestsCount(row.number_of_guests)),
    };
  }
  return {
    image: null,
    place: null,
    title: fallbackTitle,
    when: stayWhen(s.checkIn, s.checkOut),
    extra: join([kind === 'hotel' ? s.roomName : null, guests]),
    stay: staySummary(
      s.checkIn,
      s.checkOut,
      guests,
      kind === 'hotel' ? (s.roomName ?? null) : null,
    ),
  };
}

export type StartAgain = { kind: ReviewKind; listingId: string; roomTypeId: string | null };

/** Where Start again goes: Select for the same listing (and room type), or null if unknown. */
export function startAgainTarget(
  kind: ReviewKind,
  entry: { listingId: string } | null,
  row: BookingRow | null | undefined,
): StartAgain | null {
  if (row != null) {
    if ('listing' in row && row.listing !== null)
      return { kind, listingId: row.listing.id, roomTypeId: null };
    if ('hotel' in row && row.hotel !== null)
      return { kind, listingId: row.hotel.id, roomTypeId: row.room_type?.id ?? null };
    if ('apartment' in row && row.apartment !== null)
      return { kind, listingId: row.apartment.id, roomTypeId: null };
  }
  if (entry !== null && entry.listingId !== '') {
    return { kind, listingId: entry.listingId, roomTypeId: null };
  }
  return null;
}

/** What Pay shows: the server total plus the charge estimate, to 2 dp. */
export function payableTotal(total: number, charge: { amount: number } | null): number {
  return round2(total + (charge?.amount ?? 0));
}
