import { useQuery } from '@tanstack/react-query';

import { fetchEventJoinLink } from '@/features/customer/api/eventJoinApi';
import { joinLinkAsked } from '@/features/customer/domain/joinLink';
import { CustomerLoadError, customerKeys } from '@/features/customer/hooks/customerKeys';
import type { EventBookingRow } from '@/features/customer/schemas/bookings';
import { api } from '@/shared/api/instance';
import type { IsoDate } from '@/shared/lib/lagosDay';

const FRESH_MS = 5 * 60_000;

/**
 * The join link of my own paid online event (web PR 272), or null: not online, not asked for,
 * still loading, failed, or the server gave none. Nothing extra is ever said when it's missing
 * (the server decides who sees it). In memory only: the query cache isn't persisted and the
 * wallet never holds it; sign-out clears the cache.
 */
export function useEventJoinLink(
  userId: string,
  row: EventBookingRow,
  received: boolean,
  today: IsoDate,
): string | null {
  const asked = joinLinkAsked(row, received, today);
  const q = useQuery({
    queryKey: customerKeys.joinLink(userId, row.id),
    queryFn: async ({ signal }) => {
      const r = await fetchEventJoinLink(api, row.id, signal);
      if (!r.ok) throw new CustomerLoadError(r.error);
      return r.value;
    },
    enabled: asked,
    staleTime: FRESH_MS,
    refetchOnWindowFocus: false,
  });
  return asked ? (q.data ?? null) : null;
}
