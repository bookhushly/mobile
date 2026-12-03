import {
  PENDING_REINIT_MS,
  REUSE_WINDOW_MS,
  isPaymentUrl,
} from '@/features/customer/domain/checkout/paymentFlow';
import type { CheckStatus, Verified } from '@/features/customer/schemas/checkout';
import type { ApiError } from '@/shared/lib/errors';

// What Pay does for a chosen car quote. The web reuses an open checkout only for bookings, not
// for car rental (BACKEND_STATUS §9), so the app must never start a second charge while one may
// still be paid: it asks check-status first and decides here.

export type CarPayPlan =
  /** The server has a completed payment: wait for the request to read paid. */
  | { kind: 'paid'; reference: string }
  /** This device opened that same checkout recently: open it again (no new charge). */
  | { kind: 'reopen'; reference: string; url: string }
  /** A payment was started (here or elsewhere) and may still be paid: check it, don't charge. */
  | { kind: 'wait'; reference: string }
  /** An old open payment: verify it first; start a new one only if it isn't clearing. */
  | { kind: 'verifyThenStart'; reference: string }
  | { kind: 'start' }
  /** check-status didn't answer: never start a charge blind. */
  | { kind: 'cantCheck' };

type Stored = { reference: string; url: string; startedAt: number };

export function planCarPay(
  check: CheckStatus | null,
  stored: Stored | null,
  now: number,
): CarPayPlan {
  if (check === null) return { kind: 'cantCheck' };
  if (check.hasPaid) return { kind: 'paid', reference: check.payment.reference };
  if (!check.hasPending) return { kind: 'start' };
  const ref = check.payment.reference;
  if (
    stored !== null &&
    stored.reference === ref &&
    now - stored.startedAt < REUSE_WINDOW_MS &&
    isPaymentUrl(stored.url)
  ) {
    return { kind: 'reopen', reference: ref, url: stored.url };
  }
  const created = Date.parse(check.payment.created_at);
  // An unreadable age counts as recent: on doubt, no second charge.
  if (!Number.isFinite(created) || now - created < PENDING_REINIT_MS) {
    return { kind: 'wait', reference: ref };
  }
  return { kind: 'verifyThenStart', reference: ref };
}

// ── Since web #254 the server also guards a request's checkout itself ───────────────────────────

/** Initialize refused a new charge because one is open or confirmed but not yet settled (409). */
export function isPaymentInProgress(e: ApiError): boolean {
  return e.kind === 'conflict' && e.code === 'payment_in_progress';
}

/** The open payment a 409 `payment_in_progress` names, to check instead of charging again. */
export function inProgressReference(e: ApiError): string | null {
  if (!isPaymentInProgress(e) || !('body' in e)) return null;
  const body = e.body;
  if (typeof body !== 'object' || body === null || !('payment' in body)) return null;
  const payment = body.payment;
  if (typeof payment !== 'object' || payment === null || !('reference' in payment)) return null;
  const ref = payment.reference;
  return typeof ref === 'string' && ref !== '' ? ref : null;
}

/**
 * A payment that landed after the request closed: the server refunds it and never marks the
 * request paid. Verify says `refunded` even while the refund is still pending; the status route
 * says `refund_pending` until it's recorded.
 */
export function isLateRefund(v: Pick<Verified, 'verified' | 'status' | 'refunded'>): boolean {
  if (v.verified) return false;
  return v.refunded === true || v.status === 'refunded' || v.status === 'refund_pending';
}
