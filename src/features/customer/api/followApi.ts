import { followBody } from '@/features/customer/schemas/waitlist';
import type { ApiClient } from '@/shared/api/client';
import type { ApiError } from '@/shared/lib/errors';
import type { Result } from '@/shared/lib/result';

type Requester = Pick<ApiClient, 'request'>;

/**
 * Follow or unfollow an organiser: POST with `{following}` sets that state (idempotent). The body
 * is always sent: without one the route toggles, and a retry would undo the tap. Writes go through
 * the route, not RLS, so the vendor is told about a new follower.
 */
export function setFollowing(
  c: Requester,
  vendorId: string,
  following: boolean,
): Promise<Result<boolean, ApiError>> {
  return c.request(`/api/organizers/${encodeURIComponent(vendorId)}/follow`, {
    method: 'POST',
    body: { following },
    schema: followBody,
    idempotent: true,
  });
}
