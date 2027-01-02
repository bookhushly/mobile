import type { PaymentState, Verified } from '@/features/customer/schemas/checkout';
import type { ApiError } from '@/shared/lib/errors';

// What a payment answer means for the customer (P14, P15). 'unknown' is for an answer we couldn't
// get (network, 404 or 5xx from status/verify): it is never read as a refusal.
// 'refunding' and 'refunded': the booking could no longer be paid for, and the money is going, or
// has gone, back. Both are final.
export type PayVerdict = 'paid' | 'failed' | 'refunding' | 'refunded' | 'pending' | 'unknown';

const REFUND_VERDICTS: ReadonlyMap<string, 'refunding' | 'refunded'> = new Map([
  ['refund_pending', 'refunding'],
  ['refunded', 'refunded'],
]);

const TRY_AGAIN = 'Couldn’t start payment. Try again';
const FAILED_STATUSES: ReadonlySet<string> = new Set(['failed', 'expired', 'abandoned']);

/** `GET /api/payment/status/{ref}`: paid only once the server has also fulfilled the booking. */
export function fromPaymentState(p: PaymentState): PayVerdict {
  const { status, fulfilled } = p.payment;
  // 'success' is a legacy spelling of 'completed'.
  if (status === 'completed' || status === 'success') return fulfilled ? 'paid' : 'pending';
  return REFUND_VERDICTS.get(status) ?? (FAILED_STATUSES.has(status) ? 'failed' : 'pending');
}

/**
 * `POST /api/payment/verify`. Verify doesn't report `fulfilled`, so its 'paid' is only good for
 * planning (P26); the polling loop's final verdict comes from `fromPaymentState`.
 */
export function fromVerified(v: Verified): PayVerdict {
  if (v.verified && v.status === 'completed') return 'paid';
  if (!v.verified && v.status === 'failed') return 'failed';
  if (!v.verified) {
    const back = REFUND_VERDICTS.get(v.status);
    if (back !== undefined) return back;
    if (v.refunded === true) return 'refunding';
  }
  return 'pending';
}

/** The error's machine code, whatever its kind (web #223 codes every initialise error). */
function codeOf(e: ApiError): string | undefined {
  return 'code' in e ? e.code : undefined;
}

/** Coded initialise errors (P14, web #223), keyed by kind and code. */
const CODED_WORDS: ReadonlyMap<string, string> = new Map([
  ['conflict:booking_total_invalid', 'This booking’s price couldn’t be confirmed. Start again'],
  ['conflict:already_paid', 'This booking is already paid.'],
  ['conflict:booking_cancelled', 'This booking has ended. Start again to book.'],
  ['conflict:event_ended', 'This event is over, so it can’t be paid for.'],
  // Web #245: test listings pay only by card in Paystack test mode; crypto, or test mode switched
  // off on the server, still answers 409 test_listing.
  ['conflict:test_listing', 'Payment isn’t available for this test listing. No money was taken.'],
  ['unknown:email_required', 'Add an email to your profile to pay.'],
  // A provider transaction may exist: check-status settles it before any new Pay.
  ['unavailable:record_failed', 'Couldn’t start payment. Check again.'],
]);

// ── Paystack's own status on verify (web #222, V1, V2) ─────────────────────────────────────────

/** Paystack statuses web treats as final at once (`lib/payment/paystack-status.js`). */
const FINAL_FAILURES: ReadonlySet<string> = new Set(['failed', 'reversed']);

/**
 * Verify's `provider_status` says the charge is still clearing (`ongoing`, `pending`,
 * `processing`, `queued` for a transfer or USSD): never pay again over it. A status we don't know
 * counts too, as on web (`isPaystackMoneyOnItsWay`). `abandoned` is a page nobody is paying on.
 */
export function providerStillProcessing(providerStatus: string | null | undefined): boolean {
  return (
    typeof providerStatus === 'string' &&
    providerStatus !== '' &&
    providerStatus !== 'success' &&
    providerStatus !== 'abandoned' &&
    !FINAL_FAILURES.has(providerStatus)
  );
}

/**
 * This charge has their money, or may still take it: never pay again over it, at any age.
 * `clearing`: it may still land. `taken`: Paystack took it (`success`) but not the amount or
 * currency we asked for, so it isn't verified and a person has to check it (web #369).
 */
export type ChargeHeld = 'clearing' | 'taken';

export function chargeHeld(
  v: PayVerdict,
  providerStatus: string | null | undefined,
): ChargeHeld | null {
  if (providerStillProcessing(providerStatus)) return 'clearing';
  const settled = v === 'paid' || v === 'refunding' || v === 'refunded';
  return providerStatus === 'success' && !settled ? 'taken' : null;
}

export const chargeOpen = (v: PayVerdict, providerStatus: string | null | undefined): boolean =>
  chargeHeld(v, providerStatus) !== null;

/**
 * Paystack has no such payment: its page was never opened, so nothing was taken. Told apart from
 * "couldn't ask Paystack", which says nothing. A USDT payment from the website reads the same,
 * because verify doesn't say which provider it is: only web can tell (BACKEND_STATUS §9).
 */
export function neverStarted(v: Verified): boolean {
  return !v.verified && v.provider_status == null && /reference not found/i.test(v.error ?? '');
}

/** Nobody could ask Paystack: that says nothing about the money, however old the payment is. */
export function cantSay(v: Verified): boolean {
  const verdict = fromVerified(v);
  const open = verdict === 'pending' || verdict === 'unknown';
  return open && !v.provider_status && !neverStarted(v);
}

/** Nobody is paying on it: they closed Paystack's page, or never reached it. */
export const leftUnpaid = (v: Verified): boolean =>
  !v.verified && (v.provider_status === 'abandoned' || neverStarted(v));

/**
 * The only failure shown as final ("You weren't charged"): verify wrote `failed` because Paystack
 * says `failed` or `reversed`. Anything else (abandoned, in progress, unknown) is not.
 */
export function isDefinitiveFailure(v: Verified): boolean {
  return (
    !v.verified &&
    v.status === 'failed' &&
    typeof v.provider_status === 'string' &&
    FINAL_FAILURES.has(v.provider_status)
  );
}

/**
 * Resume (P5, V1): one verify and one status read for a stored reference. Paid only from a
 * fulfilled status; failed only from a definitive verify; everything else waits for a later pass.
 */
export function settleVerdict(
  v: Verified | null,
  s: PaymentState | null,
): 'paid' | 'failed' | 'refunded' | 'unknown' {
  const status = s === null ? null : fromPaymentState(s);
  if (status === 'paid') return 'paid';
  const verified = v === null ? null : fromVerified(v);
  if ([status, verified].some((x) => x === 'refunded' || x === 'refunding')) return 'refunded';
  if (v !== null && isDefinitiveFailure(v)) return 'failed';
  return 'unknown';
}

/** Words for a failed `POST /api/payment/initialize` (P14). Anything transient says try again. */
export function startErrorWords(e: ApiError): string {
  const coded = CODED_WORDS.get(`${e.kind}:${codeOf(e) ?? ''}`);
  if (coded !== undefined) return coded;
  if (e.kind === 'forbidden') return 'This booking isn’t on your account';
  if (e.kind === 'notFound') return 'Booking not found';
  return TRY_AGAIN;
}

/**
 * What a start error's button does: rebook from Select, run Pay again (check-status first), go to
 * Checking for a booking that is already paid, or nothing (a refusal).
 */
export type StartErrorAction = 'startAgain' | 'tryAgain' | 'checkAgain' | 'paid' | null;

/** The button beside `startErrorWords(e)` (P14). */
export function startErrorAction(e: ApiError): StartErrorAction {
  const code = codeOf(e);
  if (e.kind === 'conflict') {
    if (code === 'booking_total_invalid' || code === 'booking_cancelled') return 'startAgain';
    // Never retried: the caller goes to Checking, or Done when the row reads paid.
    if (code === 'already_paid') return 'paid';
  }
  if (e.kind === 'unknown' && code === 'email_required') return null;
  if (e.kind === 'conflict' && (code === 'test_listing' || code === 'event_ended')) return null;
  if (e.kind === 'unavailable' && code === 'record_failed') return 'checkAgain';
  if (e.kind === 'forbidden' || e.kind === 'notFound') return null;
  return 'tryAgain';
}
