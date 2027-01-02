import { useQuery, useQueryClient } from '@tanstack/react-query';

import { fetchCancelQuote } from '@/features/customer/api/bookingActionsApi';
import { cancelOutcome } from '@/features/customer/domain/actionOutcome';
import type { BookingKind } from '@/features/customer/domain/myBookings';
import type { ActionResult } from '@/features/customer/hooks/actionState';
import { customerKeys } from '@/features/customer/hooks/customerKeys';
import { paymentNow } from '@/features/customer/hooks/paymentNow';
import type { CancelQuote } from '@/features/customer/schemas/actions';
import { api } from '@/shared/api/instance';

type Answered = Extract<
  ActionResult<never>,
  { kind: 'refused' } | { kind: 'signedOut' } | { kind: 'rateLimited' }
>;

export type QuoteState =
  /** Not asked: cancelled, or a lost answer is being checked. It says nothing about money. */
  | { kind: 'off' }
  /** The server answered that it has no quotes: the release that refunds every cancel in full. */
  | { kind: 'none' }
  | { kind: 'loading' }
  | { kind: 'ready'; quote: CancelQuote }
  /** The booking can't be cancelled at all, the session ended, or too many tries. */
  | Answered
  /** Couldn't check: never shown as a refusal, and no cancel without the amount. */
  | { kind: 'failed' };

/**
 * The refund the person is about to agree to. Asked afresh each time the sheet opens. A booking
 * that reads `unpaid` is checked for a payment first, since the server's answer goes
 * by the same row: "you haven't paid" is only said, and a cancel only offered, when that is clear.
 */
export function useCancelQuote(
  userId: string,
  kind: BookingKind,
  id: string,
  enabled: boolean,
  unpaid: boolean,
): { state: QuoteState; refetch: () => void } {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: customerKeys.cancelQuote(userId, kind, id),
    queryFn: async () => {
      const payment = unpaid ? await paymentNow(userId, kind, id) : null;
      // It landed since this copy was read, so the page is out of date too.
      if (payment === 'paid') {
        void qc.invalidateQueries({ queryKey: customerKeys.booking(userId, kind, id) });
      }
      return { payment, r: await fetchCancelQuote(api, kind, id) };
    },
    enabled,
    staleTime: 0,
    gcTime: 0,
    retry: false,
    refetchOnReconnect: false,
    refetchOnWindowFocus: false,
  });
  const refetch = () => {
    void q.refetch();
  };
  if (!enabled) return { state: { kind: 'off' }, refetch };
  // Offline the request waits, and an amount from an earlier opening may still be here: not current.
  if (q.fetchStatus === 'paused') return { state: { kind: 'failed' }, refetch };
  if (q.isFetching) return { state: { kind: 'loading' }, refetch };
  if (q.data === undefined) return { state: { kind: 'failed' }, refetch };
  const { payment, r } = q.data;
  if (r.ok) {
    const nothingPaid = r.value === null || r.value.paid <= 0;
    if (nothingPaid && payment === 'unknown') return { state: { kind: 'failed' }, refetch };
    if (nothingPaid && payment !== null && payment !== 'clear') {
      const reason = payment === 'taken' ? 'paymentTaken' : 'paymentInProgress';
      return { state: { kind: 'refused', reason }, refetch };
    }
    return {
      state: r.value === null ? { kind: 'none' } : { kind: 'ready', quote: r.value },
      refetch,
    };
  }
  const o = cancelOutcome<never>(r);
  return {
    state:
      o.kind === 'refused' || o.kind === 'signedOut' || o.kind === 'rateLimited'
        ? o
        : { kind: 'failed' },
    refetch,
  };
}
