import { createPushRegistration } from '@/shared/push/registration';
import { err, ok } from '@/shared/lib/result';

type Call = { path: string; method?: string; body?: unknown; auth?: false };

function setup(replies: Record<string, unknown[]> = {}) {
  const calls: Call[] = [];
  let now = 0;
  let token: string | null = 'ExponentPushToken[abc]';
  let signedIn = true;
  const request = jest.fn(
    (path: string, opts: { method?: string; body?: unknown; auth?: false }) => {
      calls.push({
        path,
        method: opts.method,
        body: opts.body,
        ...(opts.auth === false ? { auth: false as const } : {}),
      });
      const key = `${opts.method ?? 'GET'} ${path}`;
      const next = replies[key]?.shift();
      return Promise.resolve(next ?? ok({ ok: true }));
    },
  );
  const reg = createPushRegistration({
    api: { request } as never,
    token: () => Promise.resolve(token),
    deviceId: () => Promise.resolve('device-secret'),
    signedIn: () => signedIn,
    platform: 'ios',
    appVersion: '1.2.0',
    now: () => now,
  });
  return {
    reg,
    calls,
    later: (ms: number) => {
      now += ms;
    },
    setSignedIn: (v: boolean) => {
      signedIn = v;
    },
    setToken: (next: string | null) => {
      token = next;
    },
  };
}

describe('push registration (web docs/mobile/PUSH_API.md)', () => {
  it('one register at a time: calls while one runs book a single rerun (no request storm)', async () => {
    // The token fetch fires the push-token listener, which registers again: before this guard
    // that looped about 170 times a second and spent the account's rate limit (2026-12-08).
    const { reg, calls } = setup();
    const outcomes = await Promise.all([
      reg.register(),
      reg.register(),
      reg.register(),
      reg.register(),
    ]);
    expect(outcomes).toEqual(['registered', 'registered', 'registered', 'registered']);
    // The run, plus one rerun for everything that arrived during it.
    expect(calls).toHaveLength(2);
    // Once it has finished, a later register is a new one.
    await reg.register();
    expect(calls).toHaveLength(3);
  });

  it('a token that changes while a register runs is the one that ends up registered', async () => {
    const { reg, calls, setToken } = setup();
    const first = reg.register();
    setToken('ExponentPushToken[new]');
    await Promise.all([first, reg.register()]);
    expect(calls.at(-1)?.body).toMatchObject({ token: 'ExponentPushToken[new]' });
  });

  it('registers the token with the platform, version and this install’s device id', async () => {
    const { reg, calls } = setup();
    expect(await reg.register()).toBe('registered');
    expect(calls).toEqual([
      {
        path: '/api/push/expo-token',
        method: 'POST',
        body: {
          token: 'ExponentPushToken[abc]',
          platform: 'ios',
          app_version: '1.2.0',
          device_id: 'device-secret',
        },
      },
    ]);
  });

  it('a token held by another account waits for the confirm push (202)', async () => {
    const { reg } = setup({
      'POST /api/push/expo-token': [ok({ pending: true, code: 'confirm_required' })],
    });
    expect(await reg.register()).toBe('pending');
  });

  it('confirms a claim once per nonce, then registers again', async () => {
    const { reg, calls } = setup({
      'POST /api/push/expo-token': [ok({ pending: true, code: 'confirm_required' })],
    });
    await reg.register();
    expect(await reg.confirm('nonce-0001')).toBe(true);
    expect(await reg.confirm('nonce-0001')).toBe(false);
    expect(calls.map((c) => `${c.method ?? ''} ${c.path}`)).toEqual([
      'POST /api/push/expo-token',
      'POST /api/push/expo-token/confirm',
      'POST /api/push/expo-token',
    ]);
    expect(calls[1]?.body).toEqual({
      token: 'ExponentPushToken[abc]',
      nonce: 'nonce-0001',
      device_id: 'device-secret',
    });
  });

  it('a failed confirm can be tried again with the same nonce', async () => {
    const { reg } = setup({
      'POST /api/push/expo-token': [ok({ pending: true, code: 'confirm_required' })],
      'POST /api/push/expo-token/confirm': [err({ kind: 'unavailable', status: 503 })],
    });
    await reg.register();
    expect(await reg.confirm('nonce-0002')).toBe(false);
    expect(await reg.confirm('nonce-0002')).toBe(true);
  });

  it('forgets a nonce after ten minutes', async () => {
    const { reg, later } = setup({
      'POST /api/push/expo-token': [
        ok({ pending: true, code: 'confirm_required' }),
        ok({ pending: true, code: 'confirm_required' }),
        ok({ pending: true, code: 'confirm_required' }),
      ],
    });
    await reg.register();
    await reg.confirm('nonce-0003');
    later(11 * 60_000);
    await reg.register();
    expect(await reg.confirm('nonce-0003')).toBe(true);
  });

  it('never answers a claim it isn’t waiting on (a forged push confirms nothing)', async () => {
    const { reg, calls } = setup();
    await reg.register();
    expect(await reg.confirm('nonce-0009')).toBe(false);
    expect(calls.filter((c) => c.path.endsWith('/confirm'))).toEqual([]);
  });

  it('a claim that lands before the 202 is read is answered once the 202 comes', async () => {
    const { reg, calls } = setup({
      'POST /api/push/expo-token': [ok({ pending: true, code: 'confirm_required' })],
    });
    expect(await reg.confirm('nonce-0010')).toBe(false);
    expect(await reg.register()).toBe('registered');
    expect(calls.filter((c) => c.path.endsWith('/confirm'))).toHaveLength(1);
  });

  it('register while signed out sends nothing (a stray listener or permission call)', async () => {
    const { reg, calls, setSignedIn } = setup();
    setSignedIn(false);
    expect(await reg.register()).toBe('signedOut');
    expect(calls).toHaveLength(0);
  });

  it('removes the registered token on sign-out, and never throws', async () => {
    const { reg, calls } = setup({
      'DELETE /api/push/expo-token': [err({ kind: 'network' })],
    });
    await reg.register();
    await expect(reg.remove()).resolves.toBeUndefined();
    expect(calls.at(-1)).toEqual({
      path: '/api/push/expo-token',
      method: 'DELETE',
      body: { token: 'ExponentPushToken[abc]', device_id: 'device-secret' },
    });
  });

  it('sign-out waits for a register still running, so the DELETE lands after its POST', async () => {
    // Otherwise the POST could arrive after the DELETE and keep the phone on the old account.
    const { reg, calls } = setup();
    const registering = reg.register();
    await reg.remove();
    await registering;
    expect(calls.map((c) => c.method)).toEqual(['POST', 'DELETE']);
  });

  it('removes the phone’s token even when this launch never registered it', async () => {
    const { reg, calls } = setup();
    await reg.remove();
    expect(calls).toEqual([
      {
        path: '/api/push/expo-token',
        method: 'DELETE',
        body: { token: 'ExponentPushToken[abc]', device_id: 'device-secret' },
      },
    ]);
  });

  describe('after a sign-out the app didn’t choose (web #260: device_id works without a session)', () => {
    it('sends the DELETE with the device id and no Authorization', async () => {
      const { reg, calls } = setup();
      await reg.register();
      await reg.removeSignedOut();
      expect(calls.at(-1)).toEqual({
        path: '/api/push/expo-token',
        method: 'DELETE',
        body: { token: 'ExponentPushToken[abc]', device_id: 'device-secret' },
        auth: false,
      });
    });

    it('is tried once, never throws, and a failure doesn’t retry', async () => {
      const { reg, calls } = setup({
        'DELETE /api/push/expo-token': [
          err({ kind: 'unavailable', status: 503, code: 'remove_failed' }),
        ],
      });
      await reg.register();
      await expect(reg.removeSignedOut()).resolves.toBeUndefined();
      expect(calls.filter((c) => c.method === 'DELETE')).toHaveLength(1);
    });

    it('is skipped when the chosen sign-out already removed the token', async () => {
      const { reg, calls } = setup();
      await reg.register();
      await reg.remove();
      await reg.removeSignedOut();
      expect(calls.filter((c) => c.method === 'DELETE')).toHaveLength(1);
    });

    it('runs again after the chosen removal failed', async () => {
      const { reg, calls } = setup({
        'DELETE /api/push/expo-token': [err({ kind: 'network' })],
      });
      await reg.register();
      await reg.remove();
      await reg.removeSignedOut();
      expect(calls.filter((c) => c.method === 'DELETE').map((c) => c.auth)).toEqual([
        undefined,
        false,
      ]);
    });

    it('a register after a removal arms it again', async () => {
      const { reg, calls } = setup();
      await reg.register();
      await reg.remove();
      await reg.register();
      await reg.removeSignedOut();
      expect(calls.filter((c) => c.method === 'DELETE')).toHaveLength(2);
    });

    it('two SIGNED_OUTs at once (useAuth and Supabase’s event) share one DELETE', async () => {
      const { reg, calls } = setup();
      await reg.register();
      await Promise.all([reg.removeSignedOut(), reg.removeSignedOut()]);
      expect(calls.filter((c) => c.method === 'DELETE')).toHaveLength(1);
    });

    it('a later SIGNED_OUT after one that worked sends nothing more', async () => {
      const { reg, calls } = setup();
      await reg.register();
      await reg.removeSignedOut();
      await reg.removeSignedOut();
      expect(calls.filter((c) => c.method === 'DELETE')).toHaveLength(1);
    });

    it('a sign-in while the expiry DELETE is in flight POSTs only after it lands', async () => {
      let land: (v: unknown) => void = () => undefined;
      const pending = new Promise((r) => {
        land = r;
      });
      const { reg, calls } = setup({ 'DELETE /api/push/expo-token': [pending] });
      await reg.register();
      const removing = reg.removeSignedOut();
      await Promise.resolve();
      await Promise.resolve();
      const registering = reg.register();
      for (let i = 0; i < 10; i++) await Promise.resolve();
      expect(calls.map((c) => c.method)).toEqual(['POST', 'DELETE']);
      land(ok({ ok: true }));
      await Promise.all([removing, registering]);
      expect(calls.map((c) => c.method)).toEqual(['POST', 'DELETE', 'POST']);
    });

    it('the DELETE is still sent when a register attempt started and failed in between', async () => {
      let land: (v: unknown) => void = () => undefined;
      const pending = new Promise((r) => {
        land = r;
      });
      const { reg, calls } = setup({
        'POST /api/push/expo-token': [ok({ ok: true }), pending],
      });
      await reg.register();
      // A register is running (its POST hasn't answered) when the session ends; then it fails.
      const first = reg.register();
      const removing = reg.removeSignedOut();
      land(err({ kind: 'unavailable', status: 503 }));
      await Promise.all([first, removing]);
      expect(calls.map((c) => `${c.method ?? ''}${c.auth === false ? ' no-auth' : ''}`)).toEqual([
        'POST',
        'POST',
        'DELETE no-auth',
      ]);
    });

    it('a stray register while signed out never cancels the DELETE', async () => {
      const { reg, calls, setSignedIn } = setup();
      await reg.register();
      setSignedIn(false);
      const removing = reg.removeSignedOut();
      await reg.register();
      await removing;
      expect(calls.map((c) => c.method)).toEqual(['POST', 'DELETE']);
    });

    it('sends nothing when there is no token or the device id can’t be read', async () => {
      const { reg, calls, setToken } = setup();
      setToken(null);
      await reg.removeSignedOut();
      expect(calls).toHaveLength(0);
    });
  });

  it('a claim that couldn’t be confirmed is tried again when the server next says 202', async () => {
    const { reg, calls } = setup({
      'POST /api/push/expo-token/confirm': [err({ kind: 'network' })],
      'POST /api/push/expo-token': [
        ok({ pending: true, code: 'confirm_required' }),
        ok({ pending: true, code: 'confirm_required' }),
      ],
    });
    await reg.register();
    expect(await reg.confirm('nonce-0001')).toBe(false);
    expect(await reg.register()).toBe('registered');
    expect(calls.filter((c) => c.path.endsWith('/confirm'))).toHaveLength(2);
  });

  it('never sends on a nonce that isn’t a short opaque string', async () => {
    const { reg, calls } = setup();
    expect(await reg.confirm('x')).toBe(false);
    expect(await reg.confirm('a b<script>')).toBe(false);
    expect(calls).toEqual([]);
  });

  it('never registers with a device id it couldn’t read or save', async () => {
    const calls: Call[] = [];
    const reg = createPushRegistration({
      api: {
        request: (p: string) => (calls.push({ path: p }), Promise.resolve(ok({ ok: true }))),
      } as never,
      token: () => Promise.resolve('ExponentPushToken[abc]'),
      deviceId: () => Promise.reject(new Error('locked')),
      signedIn: () => true,
      platform: 'ios',
      appVersion: '1.0.0',
      now: () => 0,
    });
    expect(await reg.register()).toBe('failed');
    expect(calls).toEqual([]);
  });

  it('no token (offline, simulator, no permission) is not an error', async () => {
    const calls: Call[] = [];
    const reg = createPushRegistration({
      api: { request: (p: string) => (calls.push({ path: p }), Promise.resolve(ok({}))) } as never,
      token: () => Promise.resolve(null),
      deviceId: () => Promise.resolve('d'),
      signedIn: () => true,
      platform: 'android',
      appVersion: '1.0.0',
      now: () => 0,
    });
    expect(await reg.register()).toBe('noToken');
    expect(calls).toEqual([]);
  });
});
