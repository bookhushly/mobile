import { useQuery } from '@tanstack/react-query';

import { fetchCancelQuote } from '@/features/customer/api/bookingActionsApi';
import type { BookingKind } from '@/features/customer/domain/myBookings';
import { refundNote, type RefundNote } from '@/features/customer/domain/refundPolicy';
import { customerKeys } from '@/features/customer/hooks/customerKeys';
import { api, clock } from '@/shared/api/instance';

const FRESH_MS = 60_000;

/**
 * The refund line on a booking's page, from the server's own quote. It is only information: when it
 * can't be read there is no line, and the cancel sheet still asks for the amount afresh.
 */
export function useRefundNote(
  userId: string,
  kind: BookingKind,
  id: string,
  enabled: boolean,
): RefundNote | null {
  const q = useQuery({
    queryKey: customerKeys.refundNote(userId, kind, id),
    queryFn: async () => {
      const r = await fetchCancelQuote(api, kind, id);
      return r.ok ? r.value : null;
    },
    enabled: enabled && userId !== '',
    staleTime: FRESH_MS,
    retry: false,
  });
  if (!enabled || q.data === undefined || q.data === null) return null;
  return refundNote(q.data, kind, clock.serverNow());
}
