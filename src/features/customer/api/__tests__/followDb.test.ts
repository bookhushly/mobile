import type { CustomerQuery } from '@/features/customer/api/customerDb';
import { createFollowDb, type FollowClient } from '@/features/customer/api/followDb';

// The default instance binds the native client; these tests only use createFollowDb with a fake.
jest.mock('@/shared/supabase/client', () => ({ supabase: {} }));

function fake(data: unknown, error: { code?: string } | null = null) {
  const calls: unknown[][] = [];
  const row = { data, error, status: error === null ? 200 : 400 };
  const q: CustomerQuery = Object.assign(Promise.resolve(row), {
    eq: (c: string, v: string | boolean) => {
      calls.push(['eq', c, v]);
      return q;
    },
    order: () => q,
    limit: () => q,
    maybeSingle: () => {
      calls.push(['maybeSingle']);
      return Promise.resolve(row);
    },
  });
  const client: FollowClient = {
    from: (table) => ({
      select: (columns) => {
        calls.push(['from', table, columns]);
        return q;
      },
    }),
  };
  return { client, calls };
}

it('reads my own row for the vendor: explicit column, both filters, maybeSingle', async () => {
  const { client, calls } = fake({ id: 'f1' });
  expect(await createFollowDb(client).isFollowing('u1', 'v1')).toEqual({ ok: true, value: true });
  expect(calls).toEqual([
    ['from', 'organizer_follows', 'id'],
    ['eq', 'user_id', 'u1'],
    ['eq', 'vendor_id', 'v1'],
    ['maybeSingle'],
  ]);
});

it('no row: not following', async () => {
  expect(await createFollowDb(fake(null).client).isFollowing('u1', 'v1')).toEqual({
    ok: true,
    value: false,
  });
});

it('a failed read is an error, never "not following"', async () => {
  const r = await createFollowDb(fake(null, { code: 'PGRST301' }).client).isFollowing('u1', 'v1');
  expect(r.ok).toBe(false);
});
