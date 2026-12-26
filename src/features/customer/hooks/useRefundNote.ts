import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';

import { fetchCancelQuote } from '@/features/customer/api/bookingActionsApi';
import type { BookingKind } from '@/features/customer/domain/myBookings';
import { refundNote, type RefundNote } from '@/features/customer/domain/refundPolicy';
import { customerKeys } from '@/features/customer/hooks/customerKeys';
import { useServerMinute } from '@/features/customer/hooks/useServerNow';
import { api, clock } from '@/shared/api/instance';

const FRESH_MS = 60_000;

/** `loading` keeps the line's place, so nothing under it moves when it arrives. */
export type RefundLine = RefundNote | 'loading' | null;
/** Couldn't be read: true whatever the amount turns out to be, since the sheet shows it first. */
const LATER: RefundNote = { title: 'You’ll see what you get back before you cancel', after: null };
/** The longest setTimeout can wait (about 24 days); past it, the timer would fire at once. */
const MAX_WAIT_MS = 2 ** 31 - 2000;

/**
 * The refund line on a booking's page, from the server's own quote. It is only information: the
 * cancel sheet still asks for the amount afresh. Read again when the deadline it names passes.
 */
export function useRefundNote(
  userId: string,
  kind: BookingKind,
  id: string,
  enabled: boolean,
): RefundLine {
  const on = enabled && userId !== '';
  // State, not a read during render: React Compiler would keep that until the answer changed.
  const now = useServerMinute();
  const q = useQuery({
    queryKey: customerKeys.refundNote(userId, kind, id),
    queryFn: async () => {
      const r = await fetchCancelQuote(api, kind, id);
      return r.ok ? r.value : null;
    },
    enabled: on,
    staleTime: FRESH_MS,
    retry: false,
  });
  const { data, refetch } = q;
  const until = Date.parse(data?.fullRefundUntil ?? '');
  useEffect(() => {
    const wait = until - clock.serverNow();
    if (!on || !(wait > 0 && wait < MAX_WAIT_MS)) return;
    const t = setTimeout(() => void refetch(), wait + 1000);
    return () => {
      clearTimeout(t);
    };
  }, [on, until, refetch]);
  if (!on) return null;
  if (data === undefined) return q.fetchStatus === 'fetching' ? 'loading' : LATER;
  // The server keeps naming a deadline after it has passed, so only an answer that still promises
  // everything back is out of date.
  if (data === null || (until < now && data.refund >= data.paid)) return LATER;
  return refundNote(data, kind, now);
}
