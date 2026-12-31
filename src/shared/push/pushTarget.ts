// Where a tapped push goes (web `lib/push/dispatch.js`): `type`, `category`, `link` always;
// `booking_type` and `booking_id` each on their own (route only when both came); `requestType`
// with `requestId` as a pair, `offerId` when one quote is meant; `conversation_id` on a
// `support_reply` (web PR 287). Untrusted: ids must be UUIDs.

import { z } from 'zod';

export type PushTarget =
  /** `review`: a review request, so the booking opens on its review form. */
  | { kind: 'booking'; bookingKind: BookingKind; id: string; review?: true }
  | {
      kind: 'request';
      requestType: RequestType;
      id: string;
      offerId: string | null;
    }
  | { kind: 'vendorRequest'; id: string }
  /** A friend sent me a ticket: Bookings, on that request. */
  | { kind: 'ticketShare'; shareId: string }
  /** Support replied: the Nora chat on that conversation (`null`: the newest open one). */
  | { kind: 'support'; conversationId: string | null }
  /** An event's page: tickets are back (waitlist) or an organiser I follow posted it (web #285). */
  | { kind: 'event'; id: string }
  /** "Browse new hotels…": Explore. */
  | { kind: 'explore' }
  /** Money in or out of the customer's wallet. */
  | { kind: 'wallet'; page: WalletPage }
  | { kind: 'inbox' }
  | null;

export const CLAIM_TYPE = 'push_token_claim';
/** Web notification type for a ticket a friend sent me (accepted and declined go to the sender). */
export const SHARE_RECEIVED = 'ticket_share_received';
/** Web notification type for a support agent's reply (`docs/mobile/SUPPORT_CHAT_API.md` §5). */
export const SUPPORT_REPLY = 'support_reply';
/** Web notification type for "How was your stay?". */
export const REVIEW_REQUEST = 'review_request';
/** The web's browse page (`/services`, a path or an absolute URL), which is Explore here. */
export const isExploreLink = (link: unknown): boolean =>
  typeof link === 'string' && /^(?:https?:\/\/[^/]+)?\/services\/?(?:[?#].*)?$/i.test(link.trim());
/** The web's wallet pages the app has too; any other one opens the wallet itself. */
export type WalletPage = 'home' | 'bank';
const WALLET_LINK =
  /^(?:https?:\/\/[^/]+)?\/dashboard\/customer\/wallet(?:\/([^/?#]*))?(?:[/?#].*)?$/i;
/** Which wallet page a web link is, or null when it isn't one. Untrusted. */
export function walletPageOf(link: unknown): WalletPage | null {
  const m = typeof link === 'string' ? WALLET_LINK.exec(link.trim()) : null;
  return m === null ? null : m[1] === 'bank' ? 'bank' : 'home';
}
const conversationUuid = z.uuid();

/** The conversation a `support_reply` names, when it is a UUID. */
export function supportConversation(data: unknown): string | null {
  const p = conversationUuid.safeParse(field(data, 'conversation_id'));
  return p.success ? p.data : null;
}
/** Web #285: a waitlisted event has tickets again; an organiser I follow posted an event. */
export const EVENT_TICKETS_AVAILABLE = 'event_tickets_available';
export const NEW_EVENT_FROM_ORGANIZER = 'new_event_from_organizer';
export const EVENT_TYPES: readonly string[] = [EVENT_TICKETS_AVAILABLE, NEW_EVENT_FROM_ORGANIZER];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const isUuid = (v: string): boolean => UUID.test(v);
type BookingKind = 'event' | 'hotel' | 'apartment';
type RequestType = 'car_rental' | 'logistics' | 'security';
export const isBookingKind = (v: unknown): v is BookingKind =>
  v === 'event' || v === 'hotel' || v === 'apartment';
const isRequestType = (v: string | null): v is RequestType =>
  v === 'car_rental' || v === 'logistics' || v === 'security';

function field(data: unknown, key: string): string | null {
  if (typeof data !== 'object' || data === null || !(key in data)) return null;
  const v: unknown = Reflect.get(data, key);
  return typeof v === 'string' && v !== '' ? v : null;
}
const uuid = (data: unknown, key: string) => {
  const v = field(data, key);
  return v !== null && UUID.test(v) ? v : null;
};

/**
 * The event an event notification is about: `listing_id` first, else the id in its
 * `/services/{id}` link (a path or an absolute URL). Untrusted: a UUID or null.
 */
export function eventIdOf(listingId: unknown, link: unknown): string | null {
  if (typeof listingId === 'string' && UUID.test(listingId)) return listingId;
  if (typeof link !== 'string') return null;
  const m = /^(?:https?:\/\/[^/]+)?\/services\/([^/?#]+)\/?(?:[?#].*)?$/i.exec(link.trim());
  const id = m?.[1];
  return id !== undefined && UUID.test(id) ? id : null;
}

/** The nonce of the silent "confirm this device" push, or null for any other push. */
export function isClaimPush(data: unknown): string | null {
  return field(data, 'type') === CLAIM_TYPE ? field(data, 'nonce') : null;
}

/** `mode`: the app's current mode; only customer and vendor have somewhere to open a push. */
export function pushTarget(data: unknown, mode: string): PushTarget {
  if (field(data, 'type') === CLAIM_TYPE) return null;
  const requestType = field(data, 'requestType');
  const requestId = uuid(data, 'requestId');
  const isRequest = isRequestType(requestType) && requestId !== null;
  if (mode === 'vendor') return isRequest ? { kind: 'vendorRequest', id: requestId } : null;
  if (mode !== 'customer') return null;
  if (field(data, 'type') === SUPPORT_REPLY)
    return { kind: 'support', conversationId: supportConversation(data) };
  // `booking_id` of a received share is the sender's booking, never one of mine: only the request.
  if (field(data, 'type') === SHARE_RECEIVED) {
    const shareId = uuid(data, 'ticket_share_id');
    return shareId === null ? { kind: 'inbox' } : { kind: 'ticketShare', shareId };
  }
  const type = field(data, 'type');
  if (type !== null && EVENT_TYPES.includes(type)) {
    const id = eventIdOf(field(data, 'listing_id'), field(data, 'link'));
    return id === null ? { kind: 'inbox' } : { kind: 'event', id };
  }
  // Before the booking it may name: "it's in your wallet" is about the money.
  const wallet = walletPageOf(field(data, 'link'));
  if (wallet !== null) return { kind: 'wallet', page: wallet };
  const bookingKind = field(data, 'booking_type');
  const bookingId = uuid(data, 'booking_id');
  if (isBookingKind(bookingKind) && bookingId !== null)
    return {
      kind: 'booking',
      bookingKind,
      id: bookingId,
      ...(type === REVIEW_REQUEST ? { review: true as const } : {}),
    };
  if (isRequestType(requestType) && requestId !== null)
    return { kind: 'request', requestType, id: requestId, offerId: uuid(data, 'offerId') };
  if (isExploreLink(field(data, 'link'))) return { kind: 'explore' };
  return { kind: 'inbox' };
}

function at(obj: unknown, ...path: string[]): unknown {
  let cur: unknown = obj;
  for (const key of path) {
    if (typeof cur !== 'object' || cur === null) return undefined;
    cur = Reflect.get(cur, key);
  }
  return cur;
}

function parsed(s: unknown): unknown {
  if (typeof s !== 'string') return undefined;
  try {
    return JSON.parse(s) as unknown;
  } catch {
    return undefined;
  }
}

/**
 * The claim nonce in what the background task receives (SDK 57): a tapped notification
 * (`actionIdentifier`, data under `notification.request.content.data`), or a data-only push whose
 * payload is `data.dataString` (JSON), or a plain `data` object.
 */
export function claimFromTask(payload: unknown): string | null {
  if (typeof payload === 'object' && payload !== null && 'actionIdentifier' in payload)
    return isClaimPush(at(payload, 'notification', 'request', 'content', 'data'));
  const data = at(payload, 'data');
  return isClaimPush(parsed(at(data, 'dataString'))) ?? isClaimPush(data);
}
