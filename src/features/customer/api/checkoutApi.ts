import {
  checkStatus,
  eventCreated,
  initialized,
  paymentState as paymentStateSchema,
  promoResult,
  roomAvailability as roomAvailabilitySchema,
  serviceCharge as serviceChargeSchema,
  stayCreated,
  verified,
  walletPaid,
  type CheckStatus,
  type EventCreated,
  type Initialized,
  type PaymentState,
  type PromoResult,
  type RoomAvailability,
  type ServiceCharge,
  type StayCreated,
  type Verified,
  type WalletPaid,
} from '@/features/customer/schemas/checkout';
import type { ApiClient } from '@/shared/api/client';
import type { ApiError } from '@/shared/lib/errors';
import type { Result } from '@/shared/lib/result';

type Requester = Pick<ApiClient, 'request'>;
type Api<T> = Promise<Result<T, ApiError>>;

export type StayKind = 'hotel' | 'apartment';

// ── Create ───────────────────────────────────────────────────────────────────────────────────────

/**
 * Never auto-retried by the client (contract check M2): web releases the key on a 503 that has
 * already written a booking, so a blind re-send would make a second one. The key stays, so a
 * Check again after a lost answer is a server-side replay.
 */
export function createStay(
  c: Requester,
  kind: StayKind,
  body: object,
  idemKey: string,
): Api<StayCreated> {
  return c.request(`/api/bookings/${kind}`, {
    method: 'POST',
    body,
    schema: stayCreated,
    idempotent: false,
    headers: { 'Idempotency-Key': idemKey },
  });
}

/** Never idempotent: an uncertain answer is resolved by re-reading, not by posting again. */
export function createEvent(c: Requester, body: object, free: boolean): Api<EventCreated> {
  return c.request(free ? '/api/bookings/event/free' : '/api/bookings/event/create', {
    method: 'POST',
    body,
    schema: eventCreated,
  });
}

// ── Before create (public routes: no token) ──────────────────────────────────────────────────────

export function roomAvailability(
  c: Requester,
  roomTypeId: string,
  checkIn: string,
  checkOut: string,
): Api<RoomAvailability> {
  const q = `checkIn=${encodeURIComponent(checkIn)}&checkOut=${encodeURIComponent(checkOut)}`;
  return c.request(`/api/hotels/room-types/${encodeURIComponent(roomTypeId)}/availability?${q}`, {
    auth: false,
    schema: roomAvailabilitySchema,
  });
}

export function validatePromo(
  c: Requester,
  body: { code: string; service_type: string; service_id: string; amount: number },
): Api<PromoResult> {
  return c.request('/api/promo/validate', {
    method: 'POST',
    body,
    auth: false,
    schema: promoResult,
  });
}

export function serviceCharge(c: Requester, type: string): Api<ServiceCharge> {
  return c.request(`/api/service-charges?type=${encodeURIComponent(type)}`, {
    auth: false,
    schema: serviceChargeSchema,
  });
}

// ── Payment ──────────────────────────────────────────────────────────────────────────────────────

/**
 * The body is these keys and nothing else: the server computes the amount (BACKEND_STATUS §9).
 * Without `email` (V3) web compares the signed-in owner's own email, so an open checkout for the
 * booking can be handed back (`reused: true`).
 */
export function initializePayment(
  c: Requester,
  kind: 'event' | StayKind | 'car_rental' | 'logistics' | 'security',
  bookingId: string,
  email?: string,
): Api<Initialized> {
  return c.request('/api/payment/initialize', {
    method: 'POST',
    body: {
      requestId: bookingId,
      requestType: kind,
      provider: 'paystack',
      currency: 'NGN',
      // The provider returns the payer to the app, not to web's confirmation page (which needs a
      // web session and says "Order Not Found" without one).
      return_to: 'app',
      ...(email !== undefined ? { email } : {}),
    },
    schema: initialized,
  });
}

export function checkPayment(
  c: Requester,
  kind: 'event' | StayKind | 'car_rental' | 'logistics' | 'security',
  bookingId: string,
): Api<CheckStatus> {
  return c.request('/api/payment/check-status', {
    method: 'POST',
    body: { requestId: bookingId, requestType: kind },
    schema: checkStatus,
  });
}

// It takes the money and confirms the booking in one go.
const PAYS_AND_CONFIRMS_MS = 45_000;

/**
 * Pays from the customer's wallet. `shownAmount`: the total on the screen; if it is no longer the
 * price, nothing is taken. Safe to send again, but never by itself here: after a lost answer the
 * caller has to know that it may have been taken.
 */
export function payFromWallet(
  c: Requester,
  kind: 'event' | StayKind | 'car_rental' | 'logistics' | 'security',
  bookingId: string,
  shownAmount: number,
): Api<WalletPaid> {
  return c.request('/api/wallet/pay', {
    method: 'POST',
    body: { requestType: kind, requestId: bookingId, shownAmount },
    schema: walletPaid,
    idempotent: false,
    timeoutMs: PAYS_AND_CONFIRMS_MS,
  });
}

/** The server asks Paystack up to four times, over about 14 s, before it says it couldn't. */
const ASKS_PAYSTACK_MS = 30_000;

export function verifyPayment(c: Requester, reference: string): Api<Verified> {
  return c.request('/api/payment/verify', {
    method: 'POST',
    body: { reference, provider: 'paystack' },
    schema: verified,
    timeoutMs: ASKS_PAYSTACK_MS,
  });
}

export function paymentState(c: Requester, reference: string): Api<PaymentState> {
  return c.request(`/api/payment/status/${encodeURIComponent(reference)}`, {
    schema: paymentStateSchema,
  });
}
