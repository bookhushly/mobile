import { useQuery } from '@tanstack/react-query';

import { fetchEventJoinLink } from '@/features/customer/api/eventJoinApi';
import { joinLinkAsked } from '@/features/customer/domain/joinLink';
import { CustomerLoadError, customerKeys } from '@/features/customer/hooks/customerKeys';
import type { EventBookingRow } from '@/features/customer/schemas/bookings';
import { api } from '@/shared/api/instance';
import type { IsoDate } from '@/shared/lib/lagosDay';

const FRESH_MS = 5 * 60_000;

/**
 * - `off`: not asked (not my own paid online event, or over).
 * - `loading`: no answer yet.
 * - `link`: the server gave one.
 * - `none`: the server answered with no link (it decides who sees it): nothing is said.
 * - `failed`: the read failed (network, 429, 503, timeout): never read as "no link".
 */
export type JoinLink =
  | { state: 'off' | 'loading' | 'none' }
  | { state: 'link'; url: string }
  | { state: 'failed'; retry: () => void };

/**
 * The join link of my own paid online event (web PR 272). In memory only: the query cache isn't
 * persisted and the wallet never holds it; sign-out clears the cache.
 */
export function useEventJoinLink(
  userId: string,
  row: EventBookingRow,
  received: boolean,
  today: IsoDate,
): JoinLink {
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
  if (!asked) return { state: 'off' };
  if (q.data !== undefined)
    return q.data === null ? { state: 'none' } : { state: 'link', url: q.data };
  // Offline, TanStack pauses the read instead of failing it: that is a failure to show too, or the
  // Join placeholder would hold the footer (and demote Show tickets) until the phone reconnects.
  if ((q.isError && !q.isFetching) || q.fetchStatus === 'paused')
    return {
      state: 'failed',
      retry: () => {
        void q.refetch();
      },
    };
  return { state: 'loading' };
}
