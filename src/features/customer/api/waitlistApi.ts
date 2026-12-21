import { waitlistDoneBody, waitlistStatusBody } from '@/features/customer/schemas/waitlist';
import type { ApiClient } from '@/shared/api/client';
import type { ApiError } from '@/shared/lib/errors';
import type { Result } from '@/shared/lib/result';

type Requester = Pick<ApiClient, 'request'>;

// An event's waitlist, through the web's routes only: never `event_waitlist` under RLS (its policy
// matches on email, BACKEND_STATUS §9 ask 40). Bearer on every call; the server uses the account's
// email, so the app sends none.
const path = (eventId: string) => `/api/events/${encodeURIComponent(eventId)}/waitlist`;

/** Whether I'm on the event's waitlist (a guest always reads false). */
export function fetchWaitlist(
  c: Requester,
  eventId: string,
  signal?: AbortSignal,
): Promise<Result<boolean, ApiError>> {
  return c.request(path(eventId), {
    schema: waitlistStatusBody,
    ...(signal === undefined ? {} : { signal }),
  });
}

/** Join: a duplicate is a no-op 200, so a retry is safe. 409 `tickets_available`: book instead. */
export function joinWaitlist(c: Requester, eventId: string): Promise<Result<true, ApiError>> {
  return c.request(path(eventId), {
    method: 'POST',
    body: {},
    schema: waitlistDoneBody,
    idempotent: true,
  });
}

/** Leave: 200 even when there was nothing to remove. */
export function leaveWaitlist(c: Requester, eventId: string): Promise<Result<true, ApiError>> {
  return c.request(path(eventId), {
    method: 'DELETE',
    schema: waitlistDoneBody,
    idempotent: true,
  });
}
