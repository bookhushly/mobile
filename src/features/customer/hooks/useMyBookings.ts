import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useIsFocused } from 'expo-router';
import { useMemo } from 'react';

import { customerDb } from '@/features/customer/api/customerDb';
import { isFallback } from '@/features/customer/api/fallback';
import { fetchMyBookings } from '@/features/customer/api/myBookingsApi';
import { showCheckInCode } from '@/features/customer/domain/checkInCode';
import {
  BOOKINGS_LIMIT,
  comingLine,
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
  staticTicketUrl,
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
import type { TicketShare } from '@/features/customer/schemas/ticketShares';
import { api, clock } from '@/shared/api/instance';
import { daysBetween, lagosToday, type IsoDate } from '@/shared/lib/lagosDay';
import { supabase } from '@/shared/supabase/client';

export type BookingRows = {
  events: EventBookingRow[];
  hotels: HotelBookingRow[];
  apartments: ApartmentBookingRow[];
  /**
   * Tickets friends sent me (`/api/bookings/mine`; the database read can't see them). Undefined
   * when unknown (`/mine` failed with nothing read before): never read that as "none".
   */
  received?: ReceivedGroup[];
  /** When `/mine` last answered (server clock, ms): what is carried forward is only trusted for a day. */
  mineAt?: number;
};
/** A failed `/mine` is covered by its last answer for this long; past it, that answer is unknown. */
export const CARRY_MS = 24 * 60 * 60 * 1000;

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

// A carried "waiting for" is only kept while my outgoing list (when I have it) still has that
// ticket's send pending: a declined, cancelled or accepted one is not waiting any more.
function stillPending(
  events: EventBookingRow[],
  outgoing: readonly TicketShare[] | undefined,
): EventBookingRow[] {
  if (outgoing === undefined) return events;
  const waiting = new Set(outgoing.filter((s) => s.status === 'pending').map((s) => s.ticketId));
  return events.map((e) => ({
    ...e,
    tickets: e.tickets?.map((t) => (waiting.has(t.id) ? t : { ...t, pending_to: null })) ?? null,
  }));
}

// C9: what the wallet may keep. Tickets only when they may be shown (C6), the check-in code only
// when the web rule shows it (C10).
export function walletEntries(rows: BookingRows, today: IsoDate): WalletEntry[] {
  return [
    ...rows.events.map((r): WalletEntry => {
      const b = fromEvent(r, today);
      const online = r.listing?.is_online === 'true' ? { online: true } : {};
      return canShowTickets(r) === 'show'
        ? { ...b, ...online, tickets: ownTickets(ticketsOf(r)), liveOnly: liveOnly(r) }
        : { ...b, ...online, liveOnly: liveOnly(r) };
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
  // The line was written the day it was saved ("Check-in today"), so it is worked out again too.
  const coming = e.status === 'Confirmed' || e.status === 'Checked in';
  const inHouse = e.status === 'Checked in';
  return { ...e, when, next: coming ? comingLine({ ...e, inHouse }, when, today) : e.next };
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

async function loadAll(
  userId: string,
  signal: AbortSignal | undefined,
  previous: BookingRows | undefined,
  outgoing: readonly TicketShare[] | undefined,
): Promise<BookingRows> {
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
  // Without `/mine` (a transient failure), what it said before is carried forward for up to a
  // day: the received tickets, and the printed urls and sends of the tickets the database still
  // says are mine (its `holder_id` decides). Past that, or with nothing read before, received is
  // unknown (never "none") and no send is vouched for. A carried send also has to still be
  // pending on my outgoing list, when that is known.
  const now = clock.serverNow();
  const carry =
    mine === null && previous?.mineAt !== undefined && now - previous.mineAt <= CARRY_MS
      ? previous
      : undefined;
  const received = mine !== null ? mine.received_tickets : carry?.received;
  const rows: BookingRows = {
    events:
      mine !== null
        ? mergeMine(events.value, mine, userId)
        : stillPending(mergeMine(events.value, carry ?? null, userId, true), outgoing),
    hotels: hotels.value,
    apartments: apartments.value,
    ...(received === undefined ? {} : { received }),
    ...(mine !== null ? { mineAt: now } : carry === undefined ? {} : { mineAt: carry.mineAt }),
  };
  // Fire-and-forget: a wallet that can't be written only costs the offline copy. Always saved,
  // so a ticket given away never keeps its QR offline; without `/mine` the saved copy's received
  // tickets and printed urls are kept (`keepSaved`).
  const complete = events.value.length < BOOKINGS_LIMIT;
  void saveWallet(userId, rows, gen, mine === null ? { complete } : null);
  return rows;
}

/**
 * The fresh entries, plus what only `/mine` can say, taken from the wallet saved before (when
 * `/mine` failed): printed urls (the reissue key) of tickets still mine, and, when the received
 * tickets are unknown, the saved event entries the database read doesn't have. Those are only
 * kept when that read is complete (under its limit): then a missing event is not my booking, so
 * it is a received one and never a booking whose ticket I gave away.
 */
export function keepSaved(
  fresh: readonly WalletEntry[],
  saved: readonly WalletEntry[] | null,
  opts: { receivedKnown: boolean; complete: boolean },
): WalletEntry[] {
  if (saved === null) return [...fresh];
  const urls = new Map<string, string>();
  for (const e of saved)
    for (const t of e.tickets ?? [])
      if (t.printUrl !== staticTicketUrl(t.id)) urls.set(t.id, t.printUrl);
  const merged = fresh.map((e) =>
    e.tickets === undefined
      ? e
      : {
          ...e,
          tickets: e.tickets.map((t) =>
            t.printUrl === staticTicketUrl(t.id)
              ? { ...t, printUrl: urls.get(t.id) ?? t.printUrl }
              : t,
          ),
        },
  );
  if (opts.receivedKnown || !opts.complete) return merged;
  const have = new Set(fresh.filter((e) => e.kind === 'event').map((e) => e.id));
  return [...merged, ...saved.filter((e) => e.kind === 'event' && !have.has(e.id))];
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
// not write this account's bookings back to disk. `partial`: `/mine` failed, so the saved copy
// fills in what it alone knew.
async function saveWallet(
  userId: string,
  rows: BookingRows,
  gen: number,
  partial: { complete: boolean } | null,
): Promise<void> {
  try {
    await whenIdle();
    const { data } = await supabase.auth.getSession();
    if (data.session?.user.id !== userId) return;
    const now = clock.serverNow();
    const fresh = walletEntries(rows, lagosToday(now));
    const entries =
      partial === null
        ? fresh
        : keepSaved(fresh, (await wallet.load(userId).catch(() => null))?.entries ?? null, {
            receivedKnown: rows.received !== undefined,
            complete: partial.complete,
          });
    await wallet.save(userId, entries, now, gen);
  } catch {
    // see above
  }
}

const noRefetch = (): Promise<unknown> => Promise.resolve();

export function useMyBookings(userId: string): {
  bookings: BookingLists | null;
  /** The Lagos day the lists were sorted for: what counts down to a date uses the same one. */
  today: IsoDate;
  rows: BookingRows | null;
  /** Showing wallet data because the network load failed. */
  saved: { savedAt: number } | null;
  loading: boolean;
  error: boolean;
  refetch: () => Promise<unknown>;
} {
  const isFocused = useIsFocused();
  const qc = useQueryClient();
  // Signed out (browsing): no account, so no read, no spinner, and a refetch that does nothing.
  const signedOut = userId === '';
  // C17: on focus, on foreground (TanStack's focusManager) and on pull; no interval.
  const q = useQuery({
    queryKey: customerKeys.bookings(userId),
    queryFn: ({ signal }) =>
      loadAll(
        userId,
        signal,
        qc.getQueryData<BookingRows>(customerKeys.bookings(userId)),
        qc.getQueryData<TicketShare[]>(customerKeys.shares(userId, 'outgoing')),
      ),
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
    today,
    rows: rows ?? null,
    saved: saved === null ? null : { savedAt: saved.savedAt },
    loading: signedOut ? false : failed ? w.wallet === undefined : q.isPending,
    error: failed && w.wallet === null,
    refetch: signedOut ? noRefetch : q.refetch,
  };
}
