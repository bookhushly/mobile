import type { ListingKind } from '@/features/customer/domain/discover';
import type { BookingKind, MyBooking } from '@/features/customer/domain/myBookings';
import {
  EVENT_TYPES,
  eventIdOf,
  isUuid,
  SHARE_RECEIVED,
  SUPPORT_REPLY,
  supportConversation,
} from '@/shared/push/pushTarget';
import type { NotificationRow } from '@/features/customer/schemas/notifications';

export type NotificationTarget =
  | { kind: 'booking'; bookingKind: BookingKind; id: string }
  | { kind: 'ticketShare'; shareId: string }
  /** A support reply: the Nora chat on that conversation (`null`: the newest open one). */
  | { kind: 'support'; conversationId: string | null }
  | { kind: 'tab'; tab: 'bookings' | 'account' }
  /** A listing page (`/services/{id}`: the waitlist and follow notifications). */
  | { kind: 'listing'; listingKind: ListingKind; id: string }
  | null;

const CUSTOMER = '/dashboard/customer';
const ACCOUNT_PATHS = ['/dashboard/customer/profile', '/dashboard/customer/settings', '/settings'];

/** The booking a notification is about (`data.bookingId` / `data.booking_id`), if any. */
export function notificationBookingId(n: NotificationRow): string | null {
  return bookingIdOf(n.data);
}

/** The ticket request a `ticket_share_received` notification is about; the id is untrusted. */
export function notificationShareId(n: NotificationRow): string | null {
  const v = n.type === SHARE_RECEIVED ? n.data?.ticket_share_id : undefined;
  return typeof v === 'string' && isUuid(v) ? v : null;
}

function bookingIdOf(data: NotificationRow['data']): string | null {
  const v = data?.bookingId ?? data?.booking_id;
  return typeof v === 'string' && v !== '' ? v : null;
}

// Web links are paths; tolerate an absolute URL by reading its path. Query and hash don't matter.
function pathOf(link: string): string | null {
  const s = link.trim().replace(/^https?:\/\/[^/]+/i, '');
  if (!s.startsWith('/')) return null;
  return s.replace(/[?#].*$/, '').replace(/\/+$/, '') || '/';
}

// The web's listing pages (`webListingUrl`): events at `/services/{id}`, stays under their kind.
const LISTING_PAGES: readonly [RegExp, ListingKind][] = [
  [/^\/services\/hotels\/([^/]+)$/, 'hotel'],
  [/^\/services\/serviced-apartments\/([^/]+)$/, 'apartment'],
  [/^\/services\/([^/]+)$/, 'event'],
];

function listingOf(path: string): NotificationTarget {
  for (const [re, listingKind] of LISTING_PAGES) {
    const id = re.exec(path)?.[1];
    if (id !== undefined) return isUuid(id) ? { kind: 'listing', listingKind, id } : null;
  }
  return null;
}

const under = (path: string, base: string): boolean => path === base || path.startsWith(`${base}/`);

export function notificationTarget(
  n: NotificationRow,
  myBookings: readonly MyBooking[],
): NotificationTarget {
  // A received share's `booking_id` is the sender's booking: open the request, not a booking.
  if (n.type === SHARE_RECEIVED) {
    const shareId = notificationShareId(n);
    return shareId === null ? null : { kind: 'ticketShare', shareId };
  }
  if (n.type === SUPPORT_REPLY)
    return { kind: 'support', conversationId: supportConversation(n.data) };
  // Web #285: tickets back on a waitlisted event, or a new event from an organiser I follow.
  if (EVENT_TYPES.includes(n.type)) {
    const eventId = eventIdOf(n.data?.listing_id, n.link);
    if (eventId !== null) return { kind: 'listing', listingKind: 'event', id: eventId };
  }
  const id = bookingIdOf(n.data);
  const hit = id === null ? undefined : myBookings.find((b) => b.id === id);
  if (hit !== undefined) return { kind: 'booking', bookingKind: hit.kind, id: hit.id };

  const path = n.link === null ? null : pathOf(n.link);
  if (path === null) return null;
  if (ACCOUNT_PATHS.some((p) => under(path, p))) return { kind: 'tab', tab: 'account' };
  if (under(path, CUSTOMER)) return { kind: 'tab', tab: 'bookings' };
  return listingOf(path);
}
