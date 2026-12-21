import { eventJoinBody } from '@/features/customer/schemas/eventJoin';
import type { ApiClient } from '@/shared/api/client';
import type { ApiError } from '@/shared/lib/errors';
import type { Result } from '@/shared/lib/result';

type Requester = Pick<ApiClient, 'request'>;

/**
 * An online event's join link, or null when the server gave none (not this caller's to see, or
 * no link set). GET with Bearer: the route hands the link only to the booking's current customer
 * on a paid or confirmed booking (web `lib/listings/stream-url.js`). Never logged or persisted.
 */
export function fetchEventJoinLink(
  c: Requester,
  bookingId: string,
  signal?: AbortSignal,
): Promise<Result<string | null, ApiError>> {
  return c.request(`/api/bookings/event/${encodeURIComponent(bookingId)}`, {
    schema: eventJoinBody,
    ...(signal === undefined ? {} : { signal }),
  });
}
