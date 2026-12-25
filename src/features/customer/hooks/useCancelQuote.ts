import { useQuery } from '@tanstack/react-query';

import { fetchCancelQuote } from '@/features/customer/api/bookingActionsApi';
import { cancelOutcome } from '@/features/customer/domain/actionOutcome';
import type { BookingKind } from '@/features/customer/domain/myBookings';
import type { ActionResult } from '@/features/customer/hooks/actionState';
import { customerKeys } from '@/features/customer/hooks/customerKeys';
import type { CancelQuote } from '@/features/customer/schemas/actions';
import { api } from '@/shared/api/instance';

type Refused = Extract<ActionResult<never>, { kind: 'refused' }>;

export type QuoteState =
  /** Unpaid (nothing to work out), or a server that refunds everything and has no quote. */
  | { kind: 'none' }
  | { kind: 'loading' }
  | { kind: 'ready'; quote: CancelQuote }
  /** The booking can't be cancelled at all, said before the person tries. */
  | Refused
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
  if (!enabled) return { state: { kind: 'none' }, refetch };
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
  return { state: o.kind === 'refused' ? o : { kind: 'failed' }, refetch };
}
