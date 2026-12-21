import { setFollowing } from '@/features/customer/api/followApi';
import { fetchWaitlist, joinWaitlist, leaveWaitlist } from '@/features/customer/api/waitlistApi';
import {
  followBody,
  waitlistDoneBody,
  waitlistStatusBody,
} from '@/features/customer/schemas/waitlist';

import { fakeRequester } from './fakeRequester';

const ID = 'e/1';
const PATH = '/api/events/e%2F1/waitlist';

describe('waitlist', () => {
  it('GET reads onWaitlist on the encoded path, with Bearer', async () => {
    const { client, calls } = fakeRequester({ body: { onWaitlist: true, id: 'w1' } });
    expect(await fetchWaitlist(client, ID)).toEqual({ ok: true, value: true });
    expect(calls[0]?.path).toBe(PATH);
    expect(calls[0]?.opts.method ?? 'GET').toBe('GET');
    expect(calls[0]?.opts.auth ?? true).toBe(true);
    expect(calls[0]?.opts.schema).toBe(waitlistStatusBody);
    const off = await fetchWaitlist(
      fakeRequester({ body: { onWaitlist: false, id: null } }).client,
      ID,
    );
    expect(off).toEqual({ ok: true, value: false });
  });

  it('POST sends an empty body (the server uses the account email), retry-safe', async () => {
    const { client, calls } = fakeRequester({ body: { success: true } });
    expect(await joinWaitlist(client, ID)).toEqual({ ok: true, value: true });
    expect(calls[0]).toEqual({
      path: PATH,
      opts: { method: 'POST', body: {}, schema: waitlistDoneBody, idempotent: true },
    });
  });

  it('DELETE leaves, retry-safe', async () => {
    const { client, calls } = fakeRequester({ body: { success: true } });
    expect(await leaveWaitlist(client, ID)).toEqual({ ok: true, value: true });
    expect(calls[0]).toEqual({
      path: PATH,
      opts: { method: 'DELETE', schema: waitlistDoneBody, idempotent: true },
    });
  });

  it('an odd body is a validation error, never a success', async () => {
    const r = await joinWaitlist(fakeRequester({ body: { success: false } }).client, ID);
    expect(r).toEqual({ ok: false, error: { kind: 'validation' } });
    const g = await fetchWaitlist(fakeRequester({ body: {} }).client, ID);
    expect(g).toEqual({ ok: false, error: { kind: 'validation' } });
  });

  it('passes failures through (409 tickets_available, 429)', async () => {
    const conflict = { kind: 'conflict', code: 'tickets_available' } as const;
    expect(await joinWaitlist(fakeRequester({ error: conflict }).client, ID)).toEqual({
      ok: false,
      error: conflict,
    });
    expect(
      await leaveWaitlist(fakeRequester({ error: { kind: 'rateLimited' } }).client, ID),
    ).toEqual({ ok: false, error: { kind: 'rateLimited' } });
  });
});

describe('setFollowing', () => {
  it('always sends {following} (no body would toggle) and reads the state back', async () => {
    for (const following of [true, false]) {
      const { client, calls } = fakeRequester({ body: { following } });
      expect(await setFollowing(client, 'v/1', following)).toEqual({ ok: true, value: following });
      expect(calls[0]).toEqual({
        path: '/api/organizers/v%2F1/follow',
        opts: { method: 'POST', body: { following }, schema: followBody, idempotent: true },
      });
    }
  });

  it('passes a failure through', async () => {
    const e = { kind: 'unavailable', status: 500, code: 'follow_failed' } as const;
    expect(await setFollowing(fakeRequester({ error: e }).client, 'v1', true)).toEqual({
      ok: false,
      error: e,
    });
  });
});
