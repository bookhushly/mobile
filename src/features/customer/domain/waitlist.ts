import type { ApiError } from '@/shared/lib/errors';

// Waitlist and follow failures → what the screen does. Pure. A transient failure (network,
// timeout, 429, 5xx, `join_failed`/`leave_failed`/`follow_failed`) is never a refusal; a refusal
// (400 `bad_request`, 403) is never "try again".

export type WaitlistAction = 'join' | 'leave';
/**
 * - `signIn`: 401, open the sign-in sheet.
 * - `ticketsBack`: 409 `tickets_available`, refetch the listing so booking shows (not an error).
 * - `gone`: 404, the event isn't available any more.
 * - `refused`: 400 or 403, a retry won't help (e.g. an account with no email): a stable line.
 * - `retry`: anything else, a neutral "try again" with the action still there.
 */
export type WaitlistOutcome = 'signIn' | 'ticketsBack' | 'gone' | 'refused' | 'retry';

const refusal = (e: ApiError): boolean =>
  e.kind === 'forbidden' || (e.kind === 'unknown' && e.status === 400);

export function waitlistFailure(e: ApiError, action: WaitlistAction): WaitlistOutcome {
  if (refusal(e)) return 'refused';
  switch (e.kind) {
    case 'auth':
      return 'signIn';
    case 'conflict':
      return action === 'join' && e.code === 'tickets_available' ? 'ticketsBack' : 'retry';
    case 'notFound':
      return 'gone';
    case 'network':
    case 'timeout':
    case 'rateLimited':
    case 'unavailable':
    case 'forbidden':
    case 'validation':
    case 'aborted':
    case 'unknown':
      return 'retry';
  }
}

export type FollowOutcome = 'signIn' | 'refused' | 'retry';

/** 404: the organiser is gone, which a retry won't fix either. */
export function followFailure(e: ApiError): FollowOutcome {
  if (e.kind === 'auth') return 'signIn';
  return refusal(e) || e.kind === 'notFound' ? 'refused' : 'retry';
}
