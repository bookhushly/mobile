import { useIsFocused } from 'expo-router';
import { useEffect, useRef, useState } from 'react';

import { PAYMENT_TAKEN } from '@/features/customer/domain/checkout/walletPay';
import type { BookingKind } from '@/features/customer/domain/myBookings';
import { paymentNow, type PaymentNow } from '@/features/customer/hooks/paymentNow';

const HELD_WORDS: Record<Exclude<PaymentNow, 'clear'>, string> = {
  paid: 'We’ve got your payment and are confirming your booking. Check again in a few minutes.',
  clearing: 'We’re still confirming a payment for this booking. Check again in a few minutes.',
  taken: PAYMENT_TAKEN,
  unknown: 'We couldn’t check for an earlier payment, so please don’t book again yet.',
};

/**
 * Before someone is sent off to book the same thing again. A hold can end, or a start be refused,
 * while a payment made earlier (or on the website) is still clearing, so a row that reads unpaid
 * isn't enough: the server is asked, and `go` only runs when nothing is on its way.
 */
export function useEarlierPayment(
  userId: string,
  kind: BookingKind,
  id: string,
  /** It landed since this copy was read: read the booking again. */
  onPaid: () => void,
): {
  checking: boolean;
  /** Why they can't book again yet; null until asked, and when nothing is in the way. */
  held: string | null;
  ask: (go: () => void) => Promise<void>;
} {
  const [held, setHeld] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const asking = useRef(false);
  // They may leave while the answer is on its way: nothing opens over the next screen.
  const focused = useIsFocused();
  const here = useRef(focused);
  useEffect(() => {
    here.current = focused;
    return () => {
      here.current = false;
    };
  }, [focused]);
  const ask = async (go: () => void) => {
    if (asking.current) return;
    asking.current = true;
    setChecking(true);
    const now = await paymentNow(userId, kind, id).catch((): PaymentNow => 'unknown');
    asking.current = false;
    setChecking(false);
    setHeld(now === 'clear' ? null : HELD_WORDS[now]);
    if (now === 'paid') onPaid();
    if (now === 'clear' && here.current) go();
  };
  return { checking, held, ask };
}
