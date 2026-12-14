import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';

import { cancelShare, listShares, shareTicket } from '@/features/customer/api/ticketSharesApi';
import {
  cancelShareOutcome,
  shareOutcome,
  type ActionOutcome,
} from '@/features/customer/domain/actionOutcome';
import {
  useAction,
  type ActionResult,
  type ActionState,
} from '@/features/customer/hooks/actionState';
import { CustomerLoadError, customerKeys } from '@/features/customer/hooks/customerKeys';
import { mayStillLand, unsettled } from '@/features/customer/hooks/unsettled';
import { serverFailed } from '@/features/customer/hooks/useBookingActions';
import { shareRequest, type TicketShare } from '@/features/customer/schemas/ticketShares';
import { api } from '@/shared/api/instance';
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

export type ShareDone = { toEmail: string };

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
          const pending = r.value.find((s) => s.ticketId === ticketId && s.status === 'pending');
          if (pending !== undefined) {
            o = { kind: 'done', value: { toEmail: pending.toEmail ?? sent?.email ?? '' } };
          } else if (sent !== null && !mayStillLand(sent, Date.now())) {
            // Nothing pending, and the answer can no longer land: it wasn't sent.
            o = { kind: 'notDone' };
          }
        }
      }
      if (o.kind !== 'uncertain') unsettled.clear(userId, KIND, ticketId);
      if (o.kind === 'done') {
        void qc.invalidateQueries({ queryKey: customerKeys.shares(userId, 'outgoing') });
        void qc.invalidateQueries({ queryKey: customerKeys.bookings(userId) });
      }
      // The switch went off, or a pending send exists already: the list is stale either way.
      if (o.kind === 'refused' && (o.reason === 'pendingExists' || o.reason === 'tooManyPending')) {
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

export function useCancelShare(
  userId: string,
  ticketId: string,
): {
  state: ActionState<true>;
  cancel: () => Promise<ActionResult<true> | null>;
  reset: () => void;
} {
  const qc = useQueryClient();
  const { state, run, reset } = useAction<true>();
  const cancel = useCallback(
    () =>
      run({ kind: 'sending' }, async () => {
        const r = await cancelShare(api, ticketId);
        let o: ActionResult<true> = cancelShareOutcome(r.ok ? ok(true as const) : r);
        // `not_pending`: it was answered meanwhile. Either way the list is what is true now.
        if (o.kind === 'uncertain') {
          const again = await listShares(api, 'outgoing');
          if (again.ok) {
            const still = again.value.some(
              (s) => s.ticketId === ticketId && s.status === 'pending',
            );
            o = still ? { kind: 'notDone' } : { kind: 'done', value: true };
          }
        }
        if (o.kind !== 'uncertain') {
          void qc.invalidateQueries({ queryKey: customerKeys.shares(userId, 'outgoing') });
          void qc.invalidateQueries({ queryKey: customerKeys.bookings(userId) });
        }
        return o;
      }),
    [run, qc, userId, ticketId],
  );
  return { state, cancel, reset };
}
