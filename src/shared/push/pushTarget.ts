// Where a tapped push goes (web `lib/push/dispatch.js`): `type`, `category`, `link` always;
// `booking_type` and `booking_id` each on their own (route only when both came); `requestType`
// with `requestId` as a pair, `offerId` when one quote is meant. Untrusted: ids must be UUIDs.

export type PushTarget =
  | { kind: 'booking'; bookingKind: BookingKind; id: string }
  | {
      kind: 'request';
      requestType: RequestType;
      id: string;
      offerId: string | null;
    }
  | { kind: 'vendorRequest'; id: string }
  | { kind: 'inbox' }
  | null;

export const CLAIM_TYPE = 'push_token_claim';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
type BookingKind = 'event' | 'hotel' | 'apartment';
type RequestType = 'car_rental' | 'logistics' | 'security';
const isBookingKind = (v: string | null): v is BookingKind =>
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
  const bookingKind = field(data, 'booking_type');
  const bookingId = uuid(data, 'booking_id');
  if (isBookingKind(bookingKind) && bookingId !== null)
    return { kind: 'booking', bookingKind, id: bookingId };
  if (isRequestType(requestType) && requestId !== null)
    return { kind: 'request', requestType, id: requestId, offerId: uuid(data, 'offerId') };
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
