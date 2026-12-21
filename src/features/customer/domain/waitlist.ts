import type { ApiError } from '@/shared/lib/errors';

// Waitlist and follow failures → what the screen does. Pure. A transient failure (network,
// timeout, 429, 5xx, `join_failed`/`leave_failed`/`follow_failed`) is never a refusal.

export type WaitlistAction = 'join' | 'leave';
/**
 * - `signIn`: 401, open the sign-in sheet.
 * - `ticketsBack`: 409 `tickets_available`, refetch the listing so booking shows (not an error).
 * - `gone`: 404, the event isn't available any more.
 * - `retry`: anything else, a neutral "try again" with the action still there.
 */
export type WaitlistOutcome = 'signIn' | 'ticketsBack' | 'gone' | 'retry';

export function waitlistFailure(e: ApiError, action: WaitlistAction): WaitlistOutcome {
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

export type FollowOutcome = 'signIn' | 'retry';

export function followFailure(e: ApiError): FollowOutcome {
  return e.kind === 'auth' ? 'signIn' : 'retry';
}
