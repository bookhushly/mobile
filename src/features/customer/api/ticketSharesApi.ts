import {
  cancelShareBody,
  respondBody,
  sentShareBody,
  sharesBody,
  shareRequest,
  type RespondResult,
  type SentShare,
  type TicketShare,
} from '@/features/customer/schemas/ticketShares';
import type { ApiClient } from '@/shared/api/client';
import type { ApiError } from '@/shared/lib/errors';
import { err, type Result } from '@/shared/lib/result';

type Requester = Pick<ApiClient, 'request'>;

// The three writes are irreversible POSTs/DELETEs: never `idempotent`, so the client never
// re-sends one. A lost answer is settled by re-reading `listShares`, not by sending again.

/** POST `{email}` (`user` tier). The server answers 201 with the new pending share. */
export function shareTicket(
  c: Requester,
  ticketId: string,
  email: string,
): Promise<Result<SentShare, ApiError>> {
  const body = shareRequest.safeParse({ email });
  if (!body.success) return Promise.resolve(err({ kind: 'validation' }));
  return c.request(`/api/tickets/${encodeURIComponent(ticketId)}/share`, {
    method: 'POST',
    body: body.data,
    schema: sentShareBody,
  });
}

/** DELETE, no body: withdraws the ticket's pending share. */
export function cancelShare(
  c: Requester,
  ticketId: string,
): Promise<Result<{ ok: true }, ApiError>> {
  return c.request(`/api/tickets/${encodeURIComponent(ticketId)}/share`, {
    method: 'DELETE',
    schema: cancelShareBody,
  });
}

/**
 * GET (`public` tier, per IP: web's proxy lists `/api/tickets/shares` there, though its doc says
 * `user`). While the server's sharing switch is off this answers 404, which comes back
 * as `{ kind: 'notFound' }`: the caller hides the feature on it.
 */
export function listShares(
  c: Requester,
  direction: 'incoming' | 'outgoing',
  signal?: AbortSignal,
): Promise<Result<TicketShare[], ApiError>> {
  return c.request(`/api/tickets/shares?direction=${direction}`, {
    schema: sharesBody,
    ...(signal === undefined ? {} : { signal }),
  });
}

/** POST, no body: accept or decline a share sent to me. */
export function respondShare(
  c: Requester,
  shareId: string,
  accept: boolean,
): Promise<Result<RespondResult, ApiError>> {
  return c.request(
    `/api/ticket-shares/${encodeURIComponent(shareId)}/${accept ? 'accept' : 'decline'}`,
    { method: 'POST', schema: respondBody },
  );
}
