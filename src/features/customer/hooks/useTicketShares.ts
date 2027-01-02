import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useIsFocused } from 'expo-router';
import { useCallback, useMemo } from 'react';

import {
  cancelShare,
  listShares,
  respondShare,
  shareTicket,
} from '@/features/customer/api/ticketSharesApi';
import {
  cancelShareOutcome,
  notFoundOrSharingOff,
  respondOutcome,
  shareOutcome,
  type ActionOutcome,
} from '@/features/customer/domain/actionOutcome';
import {
  useAction,
  type ActionResult,
  type ActionState,
} from '@/features/customer/hooks/actionState';
import { CustomerLoadError, customerKeys } from '@/features/customer/hooks/customerKeys';
import { useFocusRefetch } from '@/features/customer/hooks/useFocusRefetch';
import { loadFailed } from '@/features/customer/hooks/loadState';
import { mayStillLand, unsettled } from '@/features/customer/hooks/unsettled';
import { serverFailed } from '@/features/customer/hooks/useBookingActions';
import type { BookingRows } from '@/features/customer/hooks/useMyBookings';
import type { EventBookingRow } from '@/features/customer/schemas/bookings';
import { shareRequest, type TicketShare } from '@/features/customer/schemas/ticketShares';
import { api, clock } from '@/shared/api/instance';
import { ok } from '@/shared/lib/result';

// Sending a ticket is an irreversible POST: single flight, never re-sent by the app. A lost
// answer is settled by re-reading my outgoing shares (GET /api/tickets/shares), never by posting
// again. The latch is keyed by the ticket id (a ticket id never equals a booking id).

const KIND = 'event';

/** My outgoing shares. A 404 means the server's sharing switch is off. */
export function useOutgoingShares(userId: string) {
  return useQuery({
    queryKey: customerKeys.shares(userId, 'outgoing'),
    enabled: userId !== '',
    // The switch being off is an answer, not a failure: don't ask again at once.
    retry: (n, e) => !(e instanceof CustomerLoadError && e.kind === 'notFound') && n < 2,
    queryFn: async ({ signal }): Promise<TicketShare[]> => {
      const r = await listShares(api, 'outgoing', signal);
      if (!r.ok) throw new CustomerLoadError(r.error);
      return r.value;
    },
  });
}

/** True once the server has answered the outgoing list: false while loading, off (404) or failed. */
export function useSharingAvailable(userId: string): boolean {
  const q = useOutgoingShares(userId);
  if (q.error instanceof CustomerLoadError && q.error.kind === 'notFound') return false;
  return q.data !== undefined;
}

/**
 * `ended`: a lost send found already answered (the re-read), so it is not "waiting": `accepted`
 * (the friend has it) or `notTaken` (declined, cancelled or expired: the ticket is still mine).
 */
export type ShareDone = { toEmail: string; ended?: 'accepted' | 'notTaken' };

/** The server clock estimate is good to about a second (the `Date` header): a small margin. */
const CLOCK_GRACE_MS = 5_000;
const createdMs = (s: TicketShare): number => {
  const t = Date.parse(s.createdAt);
  return Number.isFinite(t) ? t : -Infinity;
};

// The details query's data (useBooking): only its row is touched here.
type Details = { row: EventBookingRow | null };

function withPending(e: EventBookingRow, ticketId: string, to: string | null): EventBookingRow {
  if (!(e.tickets ?? []).some((t) => t.id === ticketId)) return e;
  return {
    ...e,
    tickets: (e.tickets ?? []).map((t) => (t.id === ticketId ? { ...t, pending_to: to } : t)),
  };
}

/**
 * A send or a cancel the server confirmed. The details row derives `pending_to` from the cached
 * list, so both are corrected at once (never a stale "Waiting for", nor Manage actions on a ticket
 * just sent), then everything is re-read: outgoing shares, the list and the details.
 */
function followShare(qc: QueryClient, userId: string, ticketId: string, to: string | null): void {
  qc.setQueryData<BookingRows>(customerKeys.bookings(userId), (d) =>
    d === undefined ? d : { ...d, events: d.events.map((e) => withPending(e, ticketId, to)) },
  );
  qc.setQueriesData<Details>({ queryKey: customerKeys.bookingsOfKind(userId, KIND) }, (d) =>
    d?.row == null ? d : { ...d, row: withPending(d.row, ticketId, to) },
  );
  void qc.invalidateQueries({ queryKey: customerKeys.shares(userId, 'outgoing') });
  void qc.invalidateQueries({ queryKey: customerKeys.bookings(userId) });
  void qc.invalidateQueries({ queryKey: customerKeys.bookingsOfKind(userId, KIND) });
}

export function useShareTicket(
  userId: string,
  ticketId: string,
): {
  state: ActionState<ShareDone>;
  send: (email: string) => Promise<ActionResult<ShareDone> | null>;
  /** After `uncertain`: re-read my outgoing shares. Never re-posts. */
  recheck: () => Promise<ActionResult<ShareDone> | null>;
  reset: () => void;
} {
  const qc = useQueryClient();
  const { state, run, reset } = useAction<ShareDone>();

  const settle = useCallback(
    async (first: ActionOutcome<ShareDone>): Promise<ActionResult<ShareDone>> => {
      let o: ActionResult<ShareDone> = first;
      if (o.kind === 'uncertain') {
        const sent = unsettled.get(userId, KIND, ticketId);
        const r = await listShares(api, 'outgoing');
        if (r.ok) {
          const mine = r.value.filter((s) => s.ticketId === ticketId);
          const pending = mine.find((s) => s.status === 'pending');
          // This send, whatever happened to it since (accepted or declined before "Check again"):
          // any share of this ticket created at or after it went out.
          const since =
            sent?.serverSentAt === undefined
              ? undefined
              : mine.find((s) => createdMs(s) >= (sent.serverSentAt ?? 0) - CLOCK_GRACE_MS);
          const landed = pending ?? since;
          if (landed !== undefined) {
            const toEmail = landed.toEmail ?? sent?.email ?? '';
            o = {
              kind: 'done',
              value:
                landed.status === 'pending'
                  ? { toEmail }
                  : { toEmail, ended: landed.status === 'accepted' ? 'accepted' : 'notTaken' },
            };
          } else if (sent !== null && !mayStillLand(sent, Date.now())) {
            // Nothing pending, and the answer can no longer land: it wasn't sent.
            o = { kind: 'notDone' };
          }
        } else if (r.error.kind === 'notFound') {
          // The switch went off: the answer stays unsure, but the section hides.
          void qc.invalidateQueries({ queryKey: customerKeys.shares(userId, 'outgoing') });
        }
      }
      // 404 is also what the switch being off answers: the list tells them apart.
      if (o.kind === 'refused' && o.reason === 'notFound') {
        o = { kind: 'refused', reason: notFoundOrSharingOff(await listShares(api, 'outgoing')) };
      }
      if (o.kind !== 'uncertain') unsettled.clear(userId, KIND, ticketId);
      // Only a send still waiting is "Waiting for": an ended one patches nothing, just re-reads.
      if (o.kind === 'done') {
        followShare(qc, userId, ticketId, o.value.ended === undefined ? o.value.toEmail : null);
      }
      // The switch went off, or a pending send exists already: the list is stale either way (a
      // re-read 404 hides the section through useSharingAvailable).
      if (
        o.kind === 'refused' &&
        (o.reason === 'pendingExists' || o.reason === 'tooManyPending' || o.reason === 'sharingOff')
      ) {
        void qc.invalidateQueries({ queryKey: customerKeys.shares(userId, 'outgoing') });
      }
      return o;
    },
    [qc, userId, ticketId],
  );

  const recheck = useCallback(
    () => run({ kind: 'checking' }, () => settle({ kind: 'uncertain' })),
    [run, settle],
  );
  const send = useCallback(
    (email: string) => {
      // An earlier send's answer was lost: re-read only, whatever address is typed now.
      if (unsettled.get(userId, KIND, ticketId) !== null) return recheck();
      return run({ kind: 'sending' }, async (show) => {
        // A body the client won't send never sets the latch.
        const body = shareRequest.safeParse({ email });
        if (!body.success) return { kind: 'refused', reason: 'invalid' };
        unsettled.set(userId, KIND, ticketId, {
          action: 'share',
          sentAt: Date.now(),
          serverSentAt: clock.serverNow(),
          email: body.data.email,
          answered: false,
        });
        const r = await shareTicket(api, ticketId, email);
        const u = unsettled.get(userId, KIND, ticketId);
        if (u !== null && serverFailed(r)) {
          unsettled.set(userId, KIND, ticketId, { ...u, answered: true });
        }
        const o: ActionOutcome<ShareDone> = shareOutcome(
          r.ok ? ok({ toEmail: r.value.toEmail }) : r,
        );
        if (o.kind === 'uncertain') show({ kind: 'checking' });
        return settle(o);
      });
    },
    [run, settle, recheck, userId, ticketId],
  );
  return { state, send, recheck, reset };
}

// Cancelling a send is an irreversible DELETE, never re-sent by the app: a second DELETE after the
// first landed answers `not_pending`, which would read as "already answered". A lost answer is
// latched (under its own id, apart from the send's) and settled by re-reading my outgoing shares.
export function useCancelShare(
  userId: string,
  ticketId: string,
): {
  state: ActionState<true>;
  cancel: () => Promise<ActionResult<true> | null>;
  /** After `uncertain`: re-read my outgoing shares. Never re-sends the DELETE. */
  recheck: () => Promise<ActionResult<true> | null>;
  reset: () => void;
} {
  const qc = useQueryClient();
  const { state, run, reset } = useAction<true>();
  const latchId = `cancel:${ticketId}`;

  const settle = useCallback(
    async (first: ActionOutcome<true>): Promise<ActionResult<true>> => {
      let o: ActionResult<true> = first;
      // 404 is also what the switch being off answers: the list tells them apart.
      if (o.kind === 'refused' && o.reason === 'notFound') {
        o = { kind: 'refused', reason: notFoundOrSharingOff(await listShares(api, 'outgoing')) };
      }
      const lost = o.kind === 'uncertain';
      // `not_pending` may be my own earlier cancel that landed: the list decides.
      const answered = o.kind === 'refused' && o.reason === 'notPending';
      if (lost || answered) {
        const sent = unsettled.get(userId, KIND, latchId);
        const r = await listShares(api, 'outgoing');
        if (r.ok) {
          const mine = r.value
            .filter((s) => s.ticketId === ticketId)
            .sort((a, b) => createdMs(b) - createdMs(a));
          const latest = mine[0];
          if (mine.some((s) => s.status === 'pending')) {
            // Still waiting: not cancelled, once the DELETE can no longer land.
            if (lost && (sent === null || !mayStillLand(sent, Date.now()))) o = { kind: 'notDone' };
          } else if (latest === undefined || latest.status === 'cancelled') {
            o = { kind: 'done', value: true };
          } else if (latest.status === 'expired') {
            o = { kind: 'refused', reason: 'sharingClosed' };
          } else {
            // Accepted or declined meanwhile.
            o = { kind: 'refused', reason: 'notPending' };
          }
        } else if (r.error.kind === 'notFound') {
          // The switch went off: the answer stays unsure, but the section hides.
          void qc.invalidateQueries({ queryKey: customerKeys.shares(userId, 'outgoing') });
        }
      }
      if (o.kind !== 'uncertain') unsettled.clear(userId, KIND, latchId);
      if (o.kind === 'done') followShare(qc, userId, ticketId, null);
      else if (o.kind !== 'uncertain') {
        // Whatever the answer, the list on screen is out of date: re-read it (no "pull to refresh").
        void qc.invalidateQueries({ queryKey: customerKeys.shares(userId, 'outgoing') });
        void qc.invalidateQueries({ queryKey: customerKeys.bookings(userId) });
        void qc.invalidateQueries({ queryKey: customerKeys.bookingsOfKind(userId, KIND) });
      }
      return o;
    },
    [qc, userId, ticketId, latchId],
  );

  const recheck = useCallback(
    () => run({ kind: 'checking' }, () => settle({ kind: 'uncertain' })),
    [run, settle],
  );
  const cancel = useCallback(() => {
    // An earlier cancel's answer was lost: re-read only.
    if (unsettled.get(userId, KIND, latchId) !== null) return recheck();
    return run({ kind: 'sending' }, async (show) => {
      unsettled.set(userId, KIND, latchId, {
        action: 'cancelShare',
        sentAt: Date.now(),
        email: null,
        answered: false,
      });
      const r = await cancelShare(api, ticketId);
      const u = unsettled.get(userId, KIND, latchId);
      if (u !== null && serverFailed(r)) {
        unsettled.set(userId, KIND, latchId, { ...u, answered: true });
      }
      const o: ActionOutcome<true> = cancelShareOutcome(r.ok ? ok(true as const) : r);
      if (o.kind === 'uncertain') show({ kind: 'checking' });
      return settle(o);
    });
  }, [run, settle, recheck, userId, ticketId, latchId]);
  return { state, cancel, recheck, reset };
}

/** Incoming requests are polled this often while the Bookings tab is mounted. */
const INCOMING_POLL_MS = 60_000;
const INCOMING_STALE_MS = 30_000;

/**
 * Tickets friends sent me that still wait for an answer. `pending` is empty while loading, failed,
 * or while the server's sharing switch is off (404): the section then simply isn't there.
 * `failed` is a failure other than the switch being off (unknown, never "none").
 */
export function useIncomingShares(userId: string): {
  pending: TicketShare[];
  loading: boolean;
  failed: boolean;
} {
  const focused = useIsFocused();
  const q = useQuery<TicketShare[]>({
    queryKey: customerKeys.shares(userId, 'incoming'),
    enabled: userId !== '',
    staleTime: INCOMING_STALE_MS,
    // Only the switch being off (404) stops the poll; a transient failure is asked again.
    refetchInterval: (query) =>
      query.state.error instanceof CustomerLoadError && query.state.error.kind === 'notFound'
        ? false
        : INCOMING_POLL_MS,
    retry: (n, e) => !(e instanceof CustomerLoadError && e.kind === 'notFound') && n < 2,
    queryFn: async ({ signal }): Promise<TicketShare[]> => {
      const r = await listShares(api, 'incoming', signal);
      if (!r.ok) throw new CustomerLoadError(r.error);
      return r.value;
    },
  });
  useFocusRefetch(focused, q);
  const data = q.data;
  const pending = useMemo(() => (data ?? []).filter((s) => s.status === 'pending'), [data]);
  const off = q.error instanceof CustomerLoadError && q.error.kind === 'notFound';
  return {
    pending,
    loading: data === undefined && !loadFailed(q) && userId !== '',
    failed: loadFailed(q) && !off,
  };
}

export type RespondDone = 'accepted' | 'declined';

// Accept and decline are single-flight POSTs, never re-sent. A lost answer is latched under the
// share's id and settled by re-reading my incoming shares, never by answering again.
export function useRespondShare(
  userId: string,
  shareId: string,
): {
  state: ActionState<RespondDone>;
  accept: () => Promise<ActionResult<RespondDone> | null>;
  decline: () => Promise<ActionResult<RespondDone> | null>;
  /** After `uncertain`: re-read my incoming shares. Never re-posts. */
  recheck: () => Promise<ActionResult<RespondDone> | null>;
  reset: () => void;
} {
  const qc = useQueryClient();
  const { state, run, reset } = useAction<RespondDone>();

  const settle = useCallback(
    async (first: ActionOutcome<RespondDone>): Promise<ActionResult<RespondDone>> => {
      let o: ActionResult<RespondDone> = first;
      if (o.kind === 'uncertain') {
        const sent = unsettled.get(userId, KIND, shareId);
        const r = await listShares(api, 'incoming');
        if (r.ok) {
          const mine = r.value.find((s) => s.id === shareId);
          if (mine?.status === 'accepted') o = { kind: 'done', value: 'accepted' };
          else if (mine?.status === 'declined') o = { kind: 'done', value: 'declined' };
          else if (mine !== undefined && mine.status !== 'pending') {
            o = { kind: 'refused', reason: 'gone' };
          } else if (mine !== undefined && sent !== null && !mayStillLand(sent, Date.now())) {
            // Still waiting, and the answer can no longer land: it wasn't recorded.
            o = { kind: 'notDone' };
          }
        }
      }
      if (o.kind !== 'uncertain') unsettled.clear(userId, KIND, shareId);
      // From here, not a component effect: it must happen even if the row has unmounted. The row
      // is kept from the moment it starts answering, so the refetch can't take it away first.
      if (o.kind === 'done') {
        void qc.invalidateQueries({ queryKey: customerKeys.bookings(userId) });
      }
      if (o.kind === 'done' || o.kind === 'refused') {
        void qc.invalidateQueries({ queryKey: customerKeys.shares(userId, 'incoming') });
      }
      return o;
    },
    [qc, userId, shareId],
  );

  const recheck = useCallback(
    () => run({ kind: 'checking' }, () => settle({ kind: 'uncertain' })),
    [run, settle],
  );
  const answer = useCallback(
    (accept: boolean) => {
      // An earlier answer was lost: re-read only, whichever button is pressed now.
      if (unsettled.get(userId, KIND, shareId) !== null) return recheck();
      return run({ kind: 'sending' }, async (show) => {
        unsettled.set(userId, KIND, shareId, {
          action: 'respond',
          sentAt: Date.now(),
          email: null,
          answered: false,
        });
        const r = await respondShare(api, shareId, accept);
        const u = unsettled.get(userId, KIND, shareId);
        if (u !== null && serverFailed(r)) {
          unsettled.set(userId, KIND, shareId, { ...u, answered: true });
        }
        const o: ActionOutcome<RespondDone> = respondOutcome(
          r.ok ? ok<RespondDone>(r.value.status) : r,
        );
        if (o.kind === 'uncertain') show({ kind: 'checking' });
        return settle(o);
      });
    },
    [run, settle, recheck, userId, shareId],
  );
  const accept = useCallback(() => answer(true), [answer]);
  const decline = useCallback(() => answer(false), [answer]);
  return { state, accept, decline, recheck, reset };
}
