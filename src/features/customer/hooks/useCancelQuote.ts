import { useQuery } from '@tanstack/react-query';

import { fetchCancelQuote } from '@/features/customer/api/bookingActionsApi';
import { cancelOutcome } from '@/features/customer/domain/actionOutcome';
import type { BookingKind } from '@/features/customer/domain/myBookings';
import type { ActionResult } from '@/features/customer/hooks/actionState';
import { customerKeys } from '@/features/customer/hooks/customerKeys';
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

/** The refund the person is about to agree to. Asked afresh each time the sheet opens. */
export function useCancelQuote(
  userId: string,
  kind: BookingKind,
  id: string,
  enabled: boolean,
): { state: QuoteState; refetch: () => void } {
  const q = useQuery({
    queryKey: customerKeys.cancelQuote(userId, kind, id),
    queryFn: () => fetchCancelQuote(api, kind, id),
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
  const r = q.data;
  if (r === undefined) return { state: { kind: 'failed' }, refetch };
  if (r.ok) {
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
