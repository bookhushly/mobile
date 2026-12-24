import { useQuery, useQueryClient } from '@tanstack/react-query';

import { customerDb } from '@/features/customer/api/customerDb';
import { fetchMyBookings } from '@/features/customer/api/myBookingsApi';
import { isFallback } from '@/features/customer/api/fallback';
import {
  receivedAsEvent,
  receivedFromName,
  type BookingKind,
} from '@/features/customer/domain/myBookings';
import { CustomerLoadError, customerKeys } from '@/features/customer/hooks/customerKeys';
import {
  MINE_BOUND,
  mergeMine,
  walletEntryToday,
  type BookingRows,
} from '@/features/customer/hooks/useMyBookings';
import { fetchStamp, useLoadFailed } from '@/features/customer/hooks/loadState';
import { useSavedWallet, useTodayAt } from '@/features/customer/hooks/useSavedWallet';
import type { WalletEntry } from '@/features/customer/offline/wallet';
import type {
  ApartmentBookingRow,
  EventBookingRow,
  HotelBookingRow,
} from '@/features/customer/schemas/bookings';
import { api } from '@/shared/api/instance';
import type { ApiError } from '@/shared/lib/errors';
import type { IsoDate } from '@/shared/lib/lagosDay';
import type { Result } from '@/shared/lib/result';

export type BookingRowOf = {
  event: EventBookingRow;
  hotel: HotelBookingRow;
  apartment: ApartmentBookingRow;
};

type Fetchers = {
  [K in BookingKind]: (
    userId: string,
    id: string,
  ) => Promise<Result<BookingRowOf[K] | null, ApiError>>;
};
const fetchers: Fetchers = {
  event: (u, id) => customerDb.event(u, id),
  hotel: (u, id) => customerDb.hotel(u, id),
  apartment: (u, id) => customerDb.apartment(u, id),
};

type Listed = {
  [K in BookingKind]: (rows: BookingRows, id: string) => BookingRowOf[K] | undefined;
};
const listed: Listed = {
  event: (rows, id) => rows.events.find((r) => r.id === id),
  hotel: (rows, id) => rows.hotels.find((r) => r.id === id),
  apartment: (rows, id) => rows.apartments.find((r) => r.id === id),
};

// A ticket a friend sent me: its booking isn't mine, so the database read can't see it. It is in
// the received group of `/api/bookings/mine` (the same data the list shows).
type ReceivedRow<K extends BookingKind> = { row: BookingRowOf[K]; fromName: string } | undefined;
type ReceivedIn = { [K in BookingKind]: (rows: BookingRows, id: string) => ReceivedRow<K> };
const receivedIn: ReceivedIn = {
  event: (rows, id) => {
    const g = rows.received?.find((r) => r.booking_id === id);
    return g === undefined ? undefined : { row: receivedAsEvent(g), fromName: receivedFromName(g) };
  },
  hotel: () => undefined,
  apartment: () => undefined,
};

type Found<K extends BookingKind> = {
  row: BookingRowOf[K] | null;
  /** Set when this is a booking a friend sent me tickets for. */
  received: { fromName: string } | null;
};

// The database read has `holder_id` only. The list's merge (`mergeMine`) turns it into who holds
// each ticket, taking `shared_to` / `pending_to` / `print_url` from the cached `/mine` rows.
type Derive = {
  [K in BookingKind]: (
    row: BookingRowOf[K],
    userId: string,
    cached: BookingRows | undefined,
  ) => BookingRowOf[K];
};
const derive: Derive = {
  event: (row, userId, cached) => {
    const known = cached?.events.filter((e) => e.id === row.id) ?? [];
    return mergeMine([row], known.length > 0 ? { events: known } : null, userId, true)[0] ?? row;
  },
  hotel: (row) => row,
  apartment: (row) => row,
};

const noRefetch = (): Promise<unknown> => Promise.resolve();

export function useBooking<K extends BookingKind>(
  userId: string,
  kind: K,
  id: string,
): {
  /** undefined while loading (or failed); null when RLS shows no such booking. */
  row: BookingRowOf[K] | null | undefined;
  /** Who sent these tickets, when the booking is one I received (never manageable). */
  received?: { fromName: string } | null;
  /** The saved copy, only when the network load failed. */
  fromWallet: WalletEntry | null;
  /** When the saved copy was written (server clock), with `fromWallet`. */
  savedAt: number | null;
  /** Lagos today, re-read whenever a fetch settles: for status words and "today". */
  today: IsoDate;
  error: boolean;
  /** `row` is a read that worked: not the list's copy, nor one being (or waiting to be) re-read. */
  fresh: boolean;
  refetch: () => Promise<unknown>;
} {
  const qc = useQueryClient();
  const fetchOne: Fetchers[K] = fetchers[kind];
  const fromList: Listed[K] = listed[kind];
  const fromReceivedIn: ReceivedIn[K] = receivedIn[kind];
  const deriveRow: Derive[K] = derive[kind];
  // Wrapped: TanStack's placeholder typing can't resolve a bare generic row type.
  const q = useQuery<Found<K>, Error, Found<K>>({
    queryKey: customerKeys.booking(userId, kind, id),
    queryFn: async ({ signal }): Promise<Found<K>> => {
      const r = await fetchOne(userId, id);
      if (!r.ok) throw new CustomerLoadError(r.error);
      let rows = qc.getQueryData<BookingRows>(customerKeys.bookings(userId));
      if (r.value !== null) return { row: deriveRow(r.value, userId, rows), received: null };
      // Not mine by RLS: maybe a friend's ticket. In the list's received tickets, it is one;
      // otherwise (unknown, or a list that may be older than the send) one `/mine` read decides.
      let f = rows === undefined ? undefined : fromReceivedIn(rows, id);
      if (f === undefined && kind === 'event') {
        const m = await fetchMyBookings(api, signal, MINE_BOUND);
        // A failed read is not "not yours" (C17); a deploy without the route has no received.
        if (!m.ok) throw new CustomerLoadError(m.error);
        rows = {
          events: [],
          hotels: [],
          apartments: [],
          received: isFallback(m.value) ? [] : m.value.received_tickets,
        };
        f = fromReceivedIn(rows, id);
      }
      return f === undefined
        ? { row: null, received: null }
        : { row: f.row, received: { fromName: f.fromName } };
    },
    // The list row has the same columns: open the details at once while the fresh read runs.
    enabled: userId !== '',
    placeholderData: (): Found<K> | undefined => {
      const rows = qc.getQueryData<BookingRows>(customerKeys.bookings(userId));
      if (rows === undefined) return undefined;
      const row = fromList(rows, id);
      if (row !== undefined) return { row, received: null };
      const f = fromReceivedIn(rows, id);
      return f === undefined ? undefined : { row: f.row, received: { fromName: f.fromName } };
    },
  });
  const failed = useLoadFailed(q, userId);
  const { wallet } = useSavedWallet(userId, failed);
  const today = useTodayAt(fetchStamp(q));
  const saved = wallet?.entries.find((e) => e.kind === kind && e.id === id);
  // Re-dated for today; one that has ended since it was saved isn't vouched for.
  const fromWallet = saved === undefined ? null : walletEntryToday(saved, today);
  return {
    row: q.data?.row,
    received: q.data?.received ?? null,
    fromWallet,
    savedAt: fromWallet === null ? null : (wallet?.savedAt ?? null),
    today,
    error: failed && wallet !== undefined && fromWallet === null,
    fresh: q.isSuccess && !q.isPlaceholderData && q.fetchStatus === 'idle',
    refetch: userId === '' ? noRefetch : q.refetch,
  };
}
