import { checkPayment, verifyPayment } from '@/features/customer/api/checkoutApi';
import {
  cantSay,
  chargeHeld,
  fromVerified,
} from '@/features/customer/domain/checkout/paymentStatus';
import type { BookingKind } from '@/features/customer/domain/myBookings';
import { walletTries, walletTryKey } from '@/features/customer/hooks/walletTries';
import { api } from '@/shared/api/instance';

/**
 * Has anything been paid for a booking that reads unpaid? The row stays `pending` while a transfer
 * clears, and when Paystack took a payment we couldn't match, so the row alone can't say.
 * `unknown`: nobody could tell. Only `clear` may be treated as unpaid.
 */
export type PaymentNow = 'clear' | 'paid' | 'clearing' | 'taken' | 'unknown';

/** Asks only: it never starts a payment. */
export async function paymentNow(
  userId: string,
  kind: BookingKind,
  id: string,
): Promise<PaymentNow> {
  const tryKey = walletTryKey(userId, kind, id);
  await walletTries.settled(tryKey);
  // A wallet payment whose answer was lost may still land.
  const nothing = (): PaymentNow => (walletTries.mayStillLand(tryKey) ? 'clearing' : 'clear');
  const c = await checkPayment(api, kind, id);
  if (!c.ok) return 'unknown';
  if (c.value.hasPaid) return 'paid';
  if (!c.value.hasPending) return nothing();
  const v = await verifyPayment(api, c.value.payment.reference);
  if (!v.ok) return 'unknown';
  if (v.value.verified) return 'paid';
  const verdict = fromVerified(v.value);
  const held = chargeHeld(verdict, v.value.provider_status);
  if (held !== null) return held;
  if (verdict === 'refunding' || verdict === 'refunded') return nothing();
  // Nobody could ask Paystack: that says nothing about the money, however old the payment is.
  return cantSay(v.value) ? 'unknown' : nothing();
}
