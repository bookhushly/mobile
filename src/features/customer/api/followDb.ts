import { liveClient, read, type CustomerQuery } from '@/features/customer/api/customerDb';
import { followRow } from '@/features/customer/schemas/waitlist';
import type { ApiError } from '@/shared/lib/errors';
import { ok, type Result } from '@/shared/lib/result';

// "Am I following": my own `organizer_follows` row under RLS (own rows only). Writes go through
// `followApi` so the vendor is notified.
export type FollowClient = { from(table: string): { select(columns: string): CustomerQuery } };

export type FollowDb = {
  isFollowing(userId: string, vendorId: string): Promise<Result<boolean, ApiError>>;
};

export function createFollowDb(client: FollowClient): FollowDb {
  return {
    async isFollowing(userId, vendorId) {
      const r = await read(
        client
          .from('organizer_follows')
          .select('id')
          .eq('user_id', userId)
          .eq('vendor_id', vendorId)
          .maybeSingle(),
        followRow,
      );
      return r.ok ? ok(r.value !== null) : r;
    },
  };
}

export const followDb: FollowDb = createFollowDb(liveClient);
