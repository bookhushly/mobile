import type { BookingKind, MyBooking } from '@/features/customer/domain/myBookings';
import {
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
  const id = bookingIdOf(n.data);
  const hit = id === null ? undefined : myBookings.find((b) => b.id === id);
  if (hit !== undefined) return { kind: 'booking', bookingKind: hit.kind, id: hit.id };

  const path = n.link === null ? null : pathOf(n.link);
  if (path === null) return null;
  if (ACCOUNT_PATHS.some((p) => under(path, p))) return { kind: 'tab', tab: 'account' };
  if (under(path, CUSTOMER)) return { kind: 'tab', tab: 'bookings' };
  return null;
}
