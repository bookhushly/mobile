import { useQuery } from '@tanstack/react-query';
import { useIsFocused } from 'expo-router';
import { useMemo } from 'react';

import { customerDb } from '@/features/customer/api/customerDb';
import { isFallback } from '@/features/customer/api/fallback';
import { fetchMyBookings } from '@/features/customer/api/myBookingsApi';
import { showCheckInCode } from '@/features/customer/domain/checkInCode';
import {
  fromApartment,
  fromEvent,
  fromHotel,
  fromReceived,
  receivedAsEvent,
  splitBookings,
  type MyBooking,
  type When,
} from '@/features/customer/domain/myBookings';
import {
  canShowTickets,
  liveOnly,
  ownTickets,
  ticketsOf,
} from '@/features/customer/domain/tickets';
import { CustomerLoadError, customerKeys } from '@/features/customer/hooks/customerKeys';
import { useFocusRefetch } from '@/features/customer/hooks/useFocusRefetch';
import { fetchStamp, useLoadFailed } from '@/features/customer/hooks/loadState';
import { useSavedWallet, useTodayAt } from '@/features/customer/hooks/useSavedWallet';
import { wallet, type WalletEntry } from '@/features/customer/offline/wallet';
import type {
  ApartmentBookingRow,
  EventBookingRow,
  HotelBookingRow,
  MineBookings,
  ReceivedGroup,
} from '@/features/customer/schemas/bookings';
import { api, clock } from '@/shared/api/instance';
import { daysBetween, lagosToday, type IsoDate } from '@/shared/lib/lagosDay';
import { supabase } from '@/shared/supabase/client';

export type BookingRows = {
  events: EventBookingRow[];
  hotels: HotelBookingRow[];
  apartments: ApartmentBookingRow[];
  /** Tickets friends sent me (`/api/bookings/mine`; the database read can't see them). */
  received?: ReceivedGroup[];
};
export type BookingLists = { today: MyBooking[]; upcoming: MyBooking[]; past: MyBooking[] };

export function mapBookings(rows: BookingRows, today: IsoDate): MyBooking[] {
  return [
    ...rows.events.map((r) => fromEvent(r, today)),
    ...rows.hotels.map((r) => fromHotel(r, today)),
    ...rows.apartments.map((r) => fromApartment(r, today)),
    ...(rows.received ?? []).map((g) => fromReceived(g, today)),
  ];
}

// The database read (RLS) only has `holder_id`; `/api/bookings/mine` says who holds each ticket,
// the printed url (with its reissue key) and where a send is pending. Merge them by ticket id.
// Without `/mine`, a ticket whose holder isn't me is still known to be given away.
// `dbHolder`: the rows are fresh and `mine` is an older copy (a cached list), so the database's
// `holder_id` decides who holds each ticket and `mine` only adds the printed url and the address
// that belongs to that holder (a stale pending send never survives an accept).
export function mergeMine(
  events: readonly EventBookingRow[],
  mine: Pick<MineBookings, 'events'> | null,
  userId: string,
  dbHolder = false,
): EventBookingRow[] {
  const byId = new Map<string, NonNullable<EventBookingRow['tickets']>[number]>();
  for (const e of mine?.events ?? []) for (const t of e.tickets ?? []) byId.set(t.id, t);
  return events.map((e) => ({
    ...e,
    tickets:
      e.tickets?.map((t) => {
        const m = byId.get(t.id);
        const fromDb = t.holder_id == null || t.holder_id === userId ? 'me' : 'other';
        const holder = dbHolder ? fromDb : (m?.holder ?? fromDb);
        // A cached copy's address belongs to its holder: drop the one the database has outdated.
        const stale = dbHolder && holder !== m?.holder;
        return {
          ...t,
          holder,
          print_url: stale && holder === 'other' ? null : (m?.print_url ?? null),
          shared_to: stale && holder === 'me' ? null : (m?.shared_to ?? null),
          pending_to: dbHolder && (stale || holder === 'other') ? null : (m?.pending_to ?? null),
        };
      }) ?? null,
  }));
}

// C9: what the wallet may keep. Tickets only when they may be shown (C6), the check-in code only
// when the web rule shows it (C10).
export function walletEntries(rows: BookingRows, today: IsoDate): WalletEntry[] {
  return [
    ...rows.events.map((r): WalletEntry => {
      const b = fromEvent(r, today);
      return canShowTickets(r) === 'show'
        ? { ...b, tickets: ownTickets(ticketsOf(r)), liveOnly: liveOnly(r) }
        : { ...b, liveOnly: liveOnly(r) };
    }),
    ...(rows.received ?? []).map((g): WalletEntry => {
      const r = receivedAsEvent(g);
      return {
        ...fromReceived(g, today),
        tickets: ownTickets(ticketsOf(r)),
        liveOnly: liveOnly(r),
      };
    }),
    ...rows.hotels.map((r): WalletEntry => {
      const b = fromHotel(r, today);
      return showCheckInCode(r) ? { ...b, checkInCode: r.check_in_code } : b;
    }),
    ...rows.apartments.map((r) => fromApartment(r, today)),
  ];
}

// A saved entry carries the `when` of the day it was saved; re-derive it for today. An ended one
// (or a past one) is null: the wallet only vouches for today and upcoming.
export function walletEntryToday(e: WalletEntry, today: IsoDate): WalletEntry | null {
  if (e.when === 'past' || daysBetween(today, e.end) < 0) return null;
  // An early arrival saved as "today" (checked in before the date) stays today.
  const when: When = e.when === 'today' || daysBetween(today, e.start) <= 0 ? 'today' : 'upcoming';
  return { ...e, when };
}

export function walletLists(entries: readonly WalletEntry[], today: IsoDate): BookingLists {
  const live: WalletEntry[] = [];
  for (const e of entries) {
    const d = walletEntryToday(e, today);
    if (d !== null) live.push(d);
  }
  const { today: t, upcoming } = splitBookings(live);
  return { today: t, upcoming, past: [] };
}

// `/api/bookings/mine` is the only read that sees received tickets, printed urls and pending
// sends. It adds to the database read, never replaces it: any failure (or a deploy without the
// route) is `null`, and the lists load as before.
/** It only adds to the lists, so it never holds them up: a short timeout and no retries. */
export const MINE_BOUND = { timeoutMs: 8000, maxRetries: 0 } as const;

async function loadMine(signal?: AbortSignal): Promise<MineBookings | null> {
  try {
    const r = await fetchMyBookings(api, signal, MINE_BOUND);
    return r.ok && !isFallback(r.value) ? r.value : null;
  } catch {
    return null;
  }
}

async function loadAll(userId: string, signal?: AbortSignal): Promise<BookingRows> {
  // Before any await: a sign-out (and its wipe) during the load must stop this save.
  const gen = wallet.generation();
  const [events, hotels, apartments, mine] = await Promise.all([
    customerDb.events(userId),
    customerDb.hotels(userId),
    customerDb.apartments(userId),
    loadMine(signal),
  ]);
  // Any failed table fails the load: a partial list would read as "you have no hotel bookings".
  if (!events.ok) throw new CustomerLoadError(events.error);
  if (!hotels.ok) throw new CustomerLoadError(hotels.error);
  if (!apartments.ok) throw new CustomerLoadError(apartments.error);
  const rows: BookingRows = {
    events: mergeMine(events.value, mine, userId),
    hotels: hotels.value,
    apartments: apartments.value,
    received: mine?.received_tickets ?? [],
  };
  // Fire-and-forget: a wallet that can't be written only costs the offline copy.
  // Without /mine the rows lack received tickets and printed keys: saving them would replace a
  // fuller wallet with a worse one, so the previous wallet stays.
  if (mine !== null) void saveWallet(userId, rows, gen);
  return rows;
}

// The wallet write (encrypt + disk) waits until the JS thread is idle, so it never competes with
// the list's first render or a scroll (P2). Bounded: it still runs within 2 s.
function whenIdle(): Promise<void> {
  return new Promise((resolve) => {
    if (typeof requestIdleCallback === 'function')
      requestIdleCallback(
        () => {
          resolve();
        },
        { timeout: 2000 },
      );
    else setTimeout(resolve, 0);
  });
}

// Only for the account still signed in: a load that lands after sign-out (and its wipe) must
// not write this account's bookings back to disk.
async function saveWallet(userId: string, rows: BookingRows, gen: number): Promise<void> {
  try {
    await whenIdle();
    const { data } = await supabase.auth.getSession();
    if (data.session?.user.id !== userId) return;
    const now = clock.serverNow();
    await wallet.save(userId, walletEntries(rows, lagosToday(now)), now, gen);
  } catch {
    // see above
  }
}

const noRefetch = (): Promise<unknown> => Promise.resolve();

export function useMyBookings(userId: string): {
  bookings: BookingLists | null;
  rows: BookingRows | null;
  /** Showing wallet data because the network load failed. */
  saved: { savedAt: number } | null;
  loading: boolean;
  error: boolean;
  refetch: () => Promise<unknown>;
} {
  const isFocused = useIsFocused();
  // Signed out (browsing): no account, so no read, no spinner, and a refetch that does nothing.
  const signedOut = userId === '';
  // C17: on focus, on foreground (TanStack's focusManager) and on pull; no interval.
  const q = useQuery({
    queryKey: customerKeys.bookings(userId),
    queryFn: ({ signal }) => loadAll(userId, signal),
    refetchOnWindowFocus: true,
    enabled: !signedOut,
  });
  // TanStack's refetch() ignores `enabled`, so a signed-out focus regain must not reach it.
  useFocusRefetch(isFocused, { isStale: q.isStale, refetch: signedOut ? noRefetch : q.refetch });
  const failed = useLoadFailed(q, userId);
  const w = useSavedWallet(userId, failed);

  const rows = q.data;
  const today = useTodayAt(fetchStamp(q));
  const fresh = useMemo(
    () => (rows === undefined ? null : splitBookings(mapBookings(rows, today))),
    [rows, today],
  );
  const saved = w.wallet ?? null;
  const fromWallet = useMemo(
    () => (saved === null ? null : walletLists(saved.entries, today)),
    [saved, today],
  );

  return {
    bookings: fresh ?? fromWallet,
    rows: rows ?? null,
    saved: saved === null ? null : { savedAt: saved.savedAt },
    loading: signedOut ? false : failed ? w.wallet === undefined : q.isPending,
    error: failed && w.wallet === null,
    refetch: signedOut ? noRefetch : q.refetch,
  };
}
