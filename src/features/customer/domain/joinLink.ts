import { fromEvent } from '@/features/customer/domain/myBookings';
import type { EventBookingRow } from '@/features/customer/schemas/bookings';
import type { IsoDate } from '@/shared/lib/lagosDay';

// An online event's join link (web PR 272). The server hands it out with
// `GET /api/bookings/event/{id}` only to the booking's current customer (or the vendor, an admin)
// and only on a paid or confirmed booking; anyone else gets the listing with the link stripped.
// The link is private: it is kept in memory only (never the wallet, a log or analytics). Pure.

/** `category_data->>is_online` comes back as text; a boolean is tolerated. */
export const isOnline = (v: unknown) => v === true || v === 'true';

// Web `lib/listings/stream-url.js` eventBookingIsSettled, value for value.
const PAID_PAYMENT = new Set(['completed', 'paid', 'success', 'successful']);
const CONFIRMED_BOOKING = new Set(['confirmed', 'completed']);
const VOID_BOOKING = new Set(['cancelled', 'canceled', 'refunded', 'expired', 'failed', 'void']);

/** An event booking that holds a ticket: paid or confirmed, and not void (the web's rule). */
export function eventBookingSettled(b: {
  status?: string | null;
  payment_status?: string | null;
}): boolean {
  const status = (b.status ?? '').toLowerCase();
  const payment = (b.payment_status ?? '').toLowerCase();
  if (VOID_BOOKING.has(status) || payment === 'refunded') return false;
  return PAID_PAYMENT.has(payment) || CONFIRMED_BOOKING.has(status);
}

/**
 * Worth asking for the link: my own booking (never tickets a friend sent), of an online event,
 * settled by the web's rule, and not over yet.
 */
export function joinLinkAsked(row: EventBookingRow, received: boolean, today: IsoDate): boolean {
  if (received || row.listing === null || !isOnline(row.listing.is_online)) return false;
  return eventBookingSettled(row) && fromEvent(row, today).when !== 'past';
}

// https, a host without userinfo, no whitespace anywhere, a sane length.
const HTTPS_LINK = /^https:\/\/[^\s/?#@]+(?:[/?#]\S*)?$/i;
const MAX_LENGTH = 2048;

function httpsLink(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const s = v.trim();
  return s.length <= MAX_LENGTH && HTTPS_LINK.test(s) ? s : null;
}

/** The link from the route's listing: the column, else the old `category_data` key; https only. */
export function joinUrlOf(
  listing: { stream_url?: unknown; category_data?: unknown } | null,
): string | null {
  if (listing === null) return null;
  const column = httpsLink(listing.stream_url);
  if (column !== null) return column;
  const data = listing.category_data;
  return typeof data === 'object' && data !== null && !Array.isArray(data)
    ? httpsLink(Reflect.get(data, 'stream_url'))
    : null;
}
