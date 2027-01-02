import { z } from 'zod';

import { createApiClient } from '@/shared/api/client';
import { createClock } from '@/shared/lib/clock';
import { memoryKv } from '@/shared/lib/kv';

type Call = { url: string; init: RequestInit };
type Deps = Parameters<typeof createApiClient>[0];

function res(status: number, body: unknown, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), { status, headers });
}

function make(responses: (Response | Error)[], over: Partial<Deps> = {}) {
  const calls: Call[] = [];
  const dates: (string | null)[] = [];
  const queue = [...responses];
  const fetchFn = jest.fn((url: string, init: RequestInit) => {
    calls.push({ url, init });
    const next = queue.shift();
    if (!next) throw new Error('no more responses');
    return next instanceof Error ? Promise.reject(next) : Promise.resolve(next);
  }) as unknown as typeof fetch;
  const client = createApiClient({
    baseUrl: 'https://api.test',
    fetchFn,
    getAccessToken: () => Promise.resolve('tok1'),
    refreshSession: () => Promise.resolve({ token: 'tok2' }),
    clock: {
      recordServerDate: (d) => {
        dates.push(d);
      },
    },
    appVersion: '1.0.0 (7)',
    platform: 'android',
    sleep: () => Promise.resolve(),
    random: () => 0,
    ...over,
  });
  return { client, calls, dates, fetchFn };
}

const schema = z.object({ ok: z.boolean() });
const headersOf = (c: Call | undefined) => c?.init.headers as Record<string, string>;

describe('api client', () => {
  describe('a FormData body (uploads)', () => {
    it('is sent as it is, with no JSON content type, so fetch sets the multipart boundary', async () => {
      const { client, calls } = make([res(200, { ok: true })]);
      const form = new FormData();
      form.append('folder', 'proof');
      const r = await client.request('/api/upload', { method: 'POST', body: form, schema });
      expect(r.ok).toBe(true);
      expect(calls[0]?.init.body).toBe(form);
      expect(headersOf(calls[0])['Content-Type']).toBeUndefined();
    });
  });

  describe('an auth call with no token', () => {
    const noToken = () => Promise.resolve(null);

    it('refreshes first and sends the new token', async () => {
      const { client, calls } = make([res(200, { ok: true })], { getAccessToken: noToken });
      const r = await client.request('/api/x', { method: 'POST', schema });
      expect(r.ok).toBe(true);
      expect(calls).toHaveLength(1);
      expect(headersOf(calls[0])['Authorization']).toBe('Bearer tok2');
    });

    it('an invalid session sends nothing and is an auth error', async () => {
      const { client, fetchFn } = make([], {
        getAccessToken: noToken,
        refreshSession: () => Promise.resolve({ failure: 'invalid' }),
      });
      const r = await client.request('/api/bookings/event/create', { method: 'POST', schema });
      expect(r).toEqual({ ok: false, error: { kind: 'auth' } });
      expect(fetchFn).not.toHaveBeenCalled();
    });

    it('a network failure refreshing sends nothing and is a network error, not sign-in', async () => {
      const { client, fetchFn } = make([], {
        getAccessToken: noToken,
        refreshSession: () => Promise.resolve({ failure: 'network' }),
      });
      const r = await client.request('/api/bookings/event/create', { method: 'POST', schema });
      expect(r).toEqual({ ok: false, error: { kind: 'network' } });
      expect(fetchFn).not.toHaveBeenCalled();
    });

    it('refreshes at most once: a 401 on the refreshed token is an auth error', async () => {
      const refreshSession = jest.fn(() => Promise.resolve({ token: 'tok2' }));
      const { client, calls } = make([res(401, {})], { getAccessToken: noToken, refreshSession });
      const r = await client.request('/api/x', { schema });
      expect(r).toEqual({ ok: false, error: { kind: 'auth' } });
      expect(refreshSession).toHaveBeenCalledTimes(1);
      expect(calls).toHaveLength(1);
    });

    it('a public call never refreshes', async () => {
      const refreshSession = jest.fn(() => Promise.resolve({ failure: 'invalid' as const }));
      const { client, calls } = make([res(200, { ok: true })], {
        getAccessToken: noToken,
        refreshSession,
      });
      const r = await client.request('/api/x', { auth: false, schema });
      expect(r.ok).toBe(true);
      expect(refreshSession).not.toHaveBeenCalled();
      expect(headersOf(calls[0])['Authorization']).toBeUndefined();
    });
  });

  it('sends bearer + app headers and records the Date header', async () => {
    const { client, calls, dates } = make([
      res(200, { ok: true }, { date: 'Sun, 04 Oct 2026 12:00:00 GMT' }),
    ]);
    const r = await client.request('/api/x', { schema });
    expect(r).toEqual({ ok: true, value: { ok: true } });
    expect(headersOf(calls[0])['Authorization']).toBe('Bearer tok1');
    expect(headersOf(calls[0])['X-App-Version']).toBe('1.0.0 (7)');
    expect(headersOf(calls[0])['X-Platform']).toBe('android');
    expect(calls[0]?.url).toBe('https://api.test/api/x');
    expect(dates).toEqual(['Sun, 04 Oct 2026 12:00:00 GMT']);
  });

  it('refreshes once on 401 then retries once; a second 401 is an auth error (no loop)', async () => {
    const { client, calls } = make([res(401, {}), res(401, {})]);
    const r = await client.request('/api/x', { schema });
    expect(r).toEqual({ ok: false, error: { kind: 'auth' } });
    expect(calls).toHaveLength(2);
    expect(headersOf(calls[1])['Authorization']).toBe('Bearer tok2');
  });

  it('succeeds when the retry after refresh works', async () => {
    const { client } = make([res(401, {}), res(200, { ok: true })]);
    expect(await client.request('/api/x', { schema })).toEqual({
      ok: true,
      value: { ok: true },
    });
  });

  it('returns auth when refresh fails', async () => {
    const { client } = make([res(401, {})], {
      refreshSession: () => Promise.resolve({ failure: 'invalid' }),
    });
    expect(await client.request('/api/x', { schema })).toEqual({
      ok: false,
      error: { kind: 'auth' },
    });
  });

  it('retries 503 on GET up to maxRetries then returns unavailable', async () => {
    const { client, fetchFn } = make([res(503, {}), res(503, {}), res(503, {})], {
      maxRetries: 2,
    });
    const r = await client.request('/api/x', { schema });
    expect(r).toEqual({ ok: false, error: { kind: 'unavailable', status: 503, body: {} } });
    expect(fetchFn).toHaveBeenCalledTimes(3);
  });

  it('a per-call maxRetries of 0 turns the automatic retries off for that call', async () => {
    const { client, fetchFn } = make([res(503, {}), res(503, {}), res(503, {})], {
      maxRetries: 2,
    });
    const r = await client.request('/api/x', { schema, maxRetries: 0 });
    expect(r).toEqual({ ok: false, error: { kind: 'unavailable', status: 503, body: {} } });
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it('never auto-retries 429 and surfaces Retry-After', async () => {
    const { client, fetchFn } = make([res(429, {}, { 'retry-after': '30' })]);
    const r = await client.request('/api/x', { schema });
    expect(r).toEqual({ ok: false, error: { kind: 'rateLimited', retryAfterSec: 30 } });
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it('does not retry a non-idempotent POST on network error', async () => {
    const { client, fetchFn } = make([new TypeError('Network request failed')]);
    const r = await client.request('/api/x', { method: 'POST', body: {}, schema });
    expect(r).toEqual({ ok: false, error: { kind: 'network' } });
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it('retries a network error on GET', async () => {
    const { client, fetchFn } = make([
      new TypeError('Network request failed'),
      res(200, { ok: true }),
    ]);
    expect(await client.request('/api/x', { schema })).toEqual({
      ok: true,
      value: { ok: true },
    });
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });

  it('a timeout is a timeout whatever fetch calls its error (expo/fetch: plain "Error")', async () => {
    const fetchFn = jest.fn(
      (_url: string, init: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init.signal?.addEventListener('abort', () => {
            reject(new Error('The request was canceled'));
          });
        }),
    ) as unknown as typeof fetch;
    const { client } = make([], { fetchFn, maxRetries: 0, timeoutMs: 10 });
    expect(await client.request('/api/x', { schema })).toEqual({
      ok: false,
      error: { kind: 'timeout' },
    });
  });

  it.each([200, 503])(
    'a body that stalls after a %s times out instead of hanging',
    async (status) => {
      const reached: boolean[] = [];
      const stalled = Object.assign(res(status, {}), { json: () => new Promise(() => undefined) });
      const { client } = make([stalled], {
        maxRetries: 0,
        timeoutMs: 10,
        onReach: (r) => {
          reached.push(r);
        },
      });
      expect(await client.request('/api/x', { schema })).toEqual({
        ok: false,
        error: { kind: 'timeout' },
      });
      expect(reached).toEqual([false]);
    },
  );

  it('leaving while the body is still arriving is aborted, not a timeout', async () => {
    const c = new AbortController();
    const stalled = Object.assign(res(200, {}), {
      json: () => {
        c.abort();
        return new Promise(() => undefined);
      },
    });
    const { client } = make([stalled]);
    expect(await client.request('/api/x', { schema, signal: c.signal })).toEqual({
      ok: false,
      error: { kind: 'aborted' },
    });
  });

  it('turns a body that fails the schema into validation, not a crash', async () => {
    const { client } = make([res(200, { nope: 1 })]);
    expect(await client.request('/api/x', { schema })).toEqual({
      ok: false,
      error: { kind: 'validation' },
    });
  });

  it('maps a 409 with a server code to conflict', async () => {
    const { client } = make([res(409, { code: 'already_checked_in' })]);
    const r = await client.request('/api/x', { method: 'POST', body: {}, schema });
    expect(r).toMatchObject({ ok: false, error: { kind: 'conflict', code: 'already_checked_in' } });
  });

  it('reports a transient refresh failure as network (retryable), not auth', async () => {
    const { client } = make([res(401, {})], {
      refreshSession: () => Promise.resolve({ failure: 'network' }),
    });
    expect(await client.request('/api/x', { schema })).toEqual({
      ok: false,
      error: { kind: 'network' },
    });
  });

  it('does not send anything when the caller already aborted', async () => {
    const { client, fetchFn } = make([res(200, { ok: true })]);
    const c = new AbortController();
    c.abort();
    const r = await client.request('/api/x', { schema, signal: c.signal });
    expect(r).toEqual({ ok: false, error: { kind: 'aborted' } });
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('treats a caller abort mid-flight as aborted and does not retry', async () => {
    const c = new AbortController();
    const abort = Object.assign(new Error('aborted'), { name: 'AbortError' });
    const { client, fetchFn } = make([abort], { maxRetries: 2 });
    (fetchFn as unknown as jest.Mock).mockImplementationOnce(() => {
      c.abort();
      return Promise.reject(abort);
    });
    const r = await client.request('/api/x', { schema, signal: c.signal });
    expect(r).toEqual({ ok: false, error: { kind: 'aborted' } });
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it('refuses a path that could redirect the bearer token to another host', async () => {
    const { client, fetchFn } = make([res(200, { ok: true })]);
    for (const bad of ['@evil.com/x', 'api/x', '//evil.com/x', 'https://evil.com/x']) {
      expect(await client.request(bad, { schema })).toEqual({
        ok: false,
        error: { kind: 'validation' },
      });
    }
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('honours a per-request timeout and does not retry a POST', async () => {
    jest.useFakeTimers();
    try {
      const fetchFn = jest.fn(
        (_url: string, init: RequestInit) =>
          new Promise<Response>((_resolve, reject) => {
            init.signal?.addEventListener('abort', () => {
              const e = new Error('aborted');
              e.name = 'AbortError';
              reject(e);
            });
          }),
      ) as unknown as typeof fetch;
      const { client } = make([], { fetchFn });
      const p = client.request('/api/x', { method: 'POST', body: {}, schema, timeoutMs: 8000 });
      await jest.advanceTimersByTimeAsync(8000);
      await expect(p).resolves.toEqual({ ok: false, error: { kind: 'timeout' } });
      expect(fetchFn).toHaveBeenCalledTimes(1);
    } finally {
      jest.useRealTimers();
    }
  }, 10000);

  it('never retries a non-idempotent POST on 503', async () => {
    const { client, calls } = make([res(503, { code: 'lookup_failed' })]);
    const r = await client.request('/api/x', { method: 'POST', body: {}, schema });
    expect(r).toEqual({
      ok: false,
      error: {
        kind: 'unavailable',
        status: 503,
        code: 'lookup_failed',
        body: { code: 'lookup_failed' },
      },
    });
    expect(calls).toHaveLength(1);
  });
});

it('a failing clock write never turns a response into a network error', async () => {
  const storage = { ...memoryKv(), set: () => Promise.reject(new Error('disk full')) };
  const clock = createClock({ storage, now: () => Date.parse('2026-10-05T18:00:00Z') });
  const { client } = make([res(200, { ok: true }, { date: 'Mon, 05 Oct 2026 18:00:05 GMT' })], {
    clock,
  });
  const r = await client.request('/api/x', { schema: z.object({ ok: z.boolean() }) });
  expect(r).toEqual({ ok: true, value: { ok: true } });
  expect(clock.offsetMs()).toBe(5_000);
});

it('a clock that throws never turns a response into a network error', async () => {
  const { client } = make([res(200, { ok: true })], {
    clock: {
      recordServerDate: () => {
        throw new Error('boom');
      },
    },
  });
  const r = await client.request('/api/x', { schema: z.object({ ok: z.boolean() }) });
  expect(r.ok).toBe(true);
});

describe('reach reporting', () => {
  it.each([
    [200, true],
    [404, true],
    [429, true],
    [503, false],
  ])('status %i reports reached=%s', async (status, reached) => {
    const onReach = jest.fn();
    const { client } = make([res(status, { ok: true })], { onReach, maxRetries: 0 });
    await client.request('/x', { schema });
    expect(onReach).toHaveBeenCalledWith(reached);
  });
  it('a network error reports unreached', async () => {
    const onReach = jest.fn();
    const { client } = make([new TypeError('Network request failed')], { onReach });
    await client.request('/x', { method: 'POST', schema });
    expect(onReach).toHaveBeenCalledWith(false);
  });
  it('a caller abort reports nothing', async () => {
    const onReach = jest.fn();
    const controller = new AbortController();
    controller.abort();
    const { client } = make([], { onReach });
    await client.request('/x', { schema, signal: controller.signal });
    expect(onReach).not.toHaveBeenCalled();
  });
});

describe('auth: false (public routes)', () => {
  it('sends no Authorization and never reads the token', async () => {
    const getAccessToken = jest.fn(() => Promise.resolve('tok1'));
    const { client, calls } = make([res(200, { ok: true })], { getAccessToken });
    const r = await client.request('/api/listings?category=hotels', { schema, auth: false });
    expect(r.ok).toBe(true);
    expect(headersOf(calls[0])).not.toHaveProperty('Authorization');
    expect(headersOf(calls[0])['X-App-Version']).toBe('1.0.0 (7)');
    expect(getAccessToken).not.toHaveBeenCalled();
  });

  it('a 401 is returned as auth without refreshing or retrying', async () => {
    const refreshSession = jest.fn(() => Promise.resolve({ token: 'tok2' }));
    const { client, calls } = make([res(401, {})], { refreshSession });
    expect(await client.request('/api/x', { schema, auth: false })).toEqual({
      ok: false,
      error: { kind: 'auth' },
    });
    expect(refreshSession).not.toHaveBeenCalled();
    expect(calls).toHaveLength(1);
  });

  it('retries a transient failure without ever adding a token', async () => {
    const { client, calls } = make([res(503, {}), res(200, { ok: true })]);
    const r = await client.request('/api/x', { schema, auth: false });
    expect(r.ok).toBe(true);
    expect(calls).toHaveLength(2);
    for (const c of calls) expect(headersOf(c)).not.toHaveProperty('Authorization');
  });
});

describe('extra headers', () => {
  it('sends extra headers', async () => {
    const { client, calls } = make([res(200, { ok: true })]);
    await client.request('/api/x', { schema, headers: { 'Idempotency-Key': 'k1' } });
    expect(headersOf(calls[0])['Idempotency-Key']).toBe('k1');
  });

  it('extra headers cannot replace Authorization', async () => {
    const { client, calls } = make([res(200, { ok: true })]);
    await client.request('/api/x', {
      method: 'POST',
      body: {},
      schema,
      headers: {
        Authorization: 'x',
        'Content-Type': 'text/plain',
        'X-App-Version': 'evil',
        'X-Platform': 'evil',
      },
    });
    const h = headersOf(calls[0]);
    expect(h['Authorization']).toBe('Bearer tok1');
    expect(h['Content-Type']).toBe('application/json');
    expect(h['X-App-Version']).toBe('1.0.0 (7)');
    expect(h['X-Platform']).toBe('android');
  });

  it('lowercase reserved keys cannot replace the client headers', async () => {
    const { client, calls } = make([res(200, { ok: true })]);
    await client.request('/api/x', {
      method: 'POST',
      body: {},
      schema,
      headers: { authorization: 'x', 'content-type': 'text/plain', 'x-platform': 'evil' },
    });
    const h = headersOf(calls[0]);
    expect(Object.keys(h).filter((k) => k.toLowerCase() === 'authorization')).toEqual([
      'Authorization',
    ]);
    expect(h['Authorization']).toBe('Bearer tok1');
    expect(h['Content-Type']).toBe('application/json');
    expect(h['X-Platform']).toBe('android');
    expect(h['authorization']).toBeUndefined();
  });

  it('auth: false drops an extra Authorization header', async () => {
    const { client, calls } = make([res(200, { ok: true })]);
    await client.request('/api/x', { schema, auth: false, headers: { authorization: 'x' } });
    const h = headersOf(calls[0]);
    expect(Object.keys(h).some((k) => k.toLowerCase() === 'authorization')).toBe(false);
  });

  it('retries keep the same Idempotency-Key', async () => {
    const { client, calls } = make([res(503, {}), res(200, { ok: true })]);
    const r = await client.request('/api/x', {
      method: 'POST',
      body: {},
      schema,
      idempotent: true,
      headers: { 'Idempotency-Key': 'k1' },
    });
    expect(r.ok).toBe(true);
    expect(calls).toHaveLength(2);
    expect(headersOf(calls[0])['Idempotency-Key']).toBe('k1');
    expect(headersOf(calls[1])['Idempotency-Key']).toBe('k1');
  });
});

describe('a version the server no longer serves (426, web proxy.js)', () => {
  it('tells the app once per answer, and is never retried as a transient failure', async () => {
    const onUpgradeRequired = jest.fn();
    const { client, calls } = make(
      [res(426, { error: 'Update', code: 'upgrade_required', min_version: '1.2.0' })],
      { onUpgradeRequired },
    );
    const r = await client.request('/api/bookings/mine', { schema });
    expect(r.ok).toBe(false);
    expect(onUpgradeRequired).toHaveBeenCalledTimes(1);
    expect(calls).toHaveLength(1);
  });
  it('a 426 that isn’t the server’s gate (a proxy, a captive portal) doesn’t', async () => {
    const onUpgradeRequired = jest.fn();
    const { client } = make([res(426, { error: 'Upgrade Required' })], { onUpgradeRequired });
    await client.request('/api/x', { schema });
    expect(onUpgradeRequired).not.toHaveBeenCalled();
  });
  it('other refusals don’t', async () => {
    const onUpgradeRequired = jest.fn();
    const { client } = make([res(409, { code: 'conflict' })], { onUpgradeRequired });
    await client.request('/api/x', { schema });
    expect(onUpgradeRequired).not.toHaveBeenCalled();
  });
});
