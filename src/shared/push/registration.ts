import { z } from 'zod';

import type { ApiClient } from '@/shared/api/client';

// Push token registration (web `docs/mobile/PUSH_API.md`, tier `user`). Register on every start
// while signed in with permission; a token another account holds answers 202 and waits for a
// silent `push_token_claim` push, whose nonce is confirmed once (claims last 10 minutes); the token
// is removed before sign-out drops the session, and again without one after any sign-out the
// chosen removal didn't cover (expired or revoked session): `device_id` proves the install (#260).

const registered = z.union([
  z.object({ ok: z.literal(true) }),
  z.object({ pending: z.literal(true) }),
]);
const done = z.object({ ok: z.literal(true) });

const NONCE_TTL_MS = 10 * 60_000;
/** Untrusted push data: a nonce is a short opaque string, nothing else is sent on. */
const NONCE = /^[A-Za-z0-9._~-]{8,200}$/;
const PATH = '/api/push/expo-token';

type Deps = {
  api: Pick<ApiClient, 'request'>;
  /** The Expo push token, or null when there is none to be had (no permission, offline, …). */
  token: () => Promise<string | null>;
  /** A random per-install secret (the server keeps only its hash). */
  deviceId: () => Promise<string>;
  /** Signed in for real: nothing registers without a session (a stray listener or primer call). */
  signedIn: () => boolean;
  platform: 'ios' | 'android';
  appVersion: string;
  now: () => number;
};

export type RegisterOutcome = 'registered' | 'pending' | 'noToken' | 'failed' | 'signedOut';

export function createPushRegistration(d: Deps) {
  let lastToken: string | null = null;
  // The chosen sign-out's DELETE went through: nothing left for the after-sign-out step to do.
  let removed = false;
  const confirmed = new Map<string, number>();
  // Claims that couldn't be confirmed yet (offline, a locked phone): tried again on the next
  // register, while they last (PUSH_API: keep received nonces for 10 minutes).
  const waiting = new Map<string, number>();
  // When this install last heard 202 `confirm_required`: a claim is only ever answered while it
  // is waiting on one, never unsolicited (a forged push can't make it confirm anything).
  let pendingSince: number | null = null;
  const awaitingClaim = () => pendingSince !== null && d.now() - pendingSince <= NONCE_TTL_MS;
  const fresh = (m: Map<string, number>) => {
    const now = d.now();
    for (const [n, at] of m) if (now - at > NONCE_TTL_MS) m.delete(n);
  };

  // One register at a time. Fetching the token fires the push-token listener, which registers
  // again; without this that looped about 170 times a second and spent the account's whole rate
  // limit, so bookings got 429 (2026-12-08). A call while one runs may carry news the run already
  // missed (a new token, a granted permission), so it books one more run after it: never more
  // than one, and the listener drops the repeat event that run's own token fetch fires.
  let running: Promise<RegisterOutcome> | null = null;
  let asked = 0;
  // The after-sign-out DELETE in flight, shared by every SIGNED_OUT that lands meanwhile (the app's
  // own and Supabase's event). A register waits for it, so the next account's POST always lands
  // after the old account's DELETE.
  let signedOutRemoval: Promise<void> | null = null;
  // The register attempt in flight (one POST), which that DELETE waits for: never the whole run,
  // whose next attempt may itself be waiting on the DELETE.
  let attempt: Promise<RegisterOutcome> | null = null;
  function register(): Promise<RegisterOutcome> {
    if (!d.signedIn()) return Promise.resolve('signedOut');
    asked += 1;
    if (running) return running;
    const run = async (): Promise<RegisterOutcome> => {
      for (;;) {
        const before = asked;
        const outcome = await registerOnce();
        if (asked === before) return outcome;
      }
    };
    running = run().finally(() => {
      running = null;
    });
    return running;
  }

  async function registerOnce(): Promise<RegisterOutcome> {
    if (signedOutRemoval !== null) await signedOutRemoval;
    if (!d.signedIn()) return 'signedOut';
    const p = registerAttempt();
    attempt = p;
    try {
      return await p;
    } finally {
      if (attempt === p) attempt = null;
    }
  }

  async function registerAttempt(): Promise<RegisterOutcome> {
    let token: string | null;
    try {
      token = await d.token();
    } catch {
      token = null;
    }
    if (token === null) return 'noToken';
    let device: string;
    try {
      device = await d.deviceId();
    } catch {
      return 'failed';
    }
    const r = await d.api.request(PATH, {
      method: 'POST',
      body: { token, platform: d.platform, app_version: d.appVersion, device_id: device },
      schema: registered,
    });
    if (!r.ok) return 'failed';
    lastToken = token;
    removed = false;
    if ('pending' in r.value) {
      pendingSince = d.now();
      fresh(waiting);
      for (const nonce of [...waiting.keys()])
        if (await confirmOnce(nonce, token)) return 'registered';
      return 'pending';
    }
    pendingSince = null;
    return 'registered';
  }

  async function removeWithoutSession(): Promise<void> {
    await attempt?.catch(() => undefined);
    try {
      const token = lastToken ?? (await d.token());
      if (token === null) return;
      const body = { token, device_id: await d.deviceId() };
      const r = await d.api.request(PATH, {
        method: 'DELETE',
        body,
        schema: done,
        auth: false,
        maxRetries: 0,
      });
      if (r.ok) {
        lastToken = null;
        removed = true;
      }
    } catch {
      // Best effort.
    }
  }

  /** One confirm of `nonce` for `token`; remembered either way so it's tried once per claim. */
  async function confirmOnce(nonce: string, token: string): Promise<boolean> {
    const r = await d.api.request(`${PATH}/confirm`, {
      method: 'POST',
      body: { token, nonce, device_id: await d.deviceId() },
      schema: done,
    });
    // A failed confirm may be tried again with the same nonce (503 `confirm_failed`).
    if (!r.ok) {
      waiting.set(nonce, waiting.get(nonce) ?? d.now());
      return false;
    }
    waiting.delete(nonce);
    confirmed.set(nonce, d.now());
    pendingSince = null;
    return true;
  }

  return {
    register,

    /** Answers a claim push. True when this call confirmed it (then registers again). */
    async confirm(nonce: string): Promise<boolean> {
      if (!NONCE.test(nonce)) return false;
      fresh(confirmed);
      if (confirmed.has(nonce)) return false;
      // Not waiting on a claim (yet): held, and answered if a 202 follows within its lifetime (the
      // push can land before the 202 itself is read).
      if (!awaitingClaim()) {
        waiting.set(nonce, waiting.get(nonce) ?? d.now());
        return false;
      }
      let token: string | null;
      try {
        token = lastToken ?? (await d.token());
        if (token === null) {
          waiting.set(nonce, waiting.get(nonce) ?? d.now());
          return false;
        }
        if (!(await confirmOnce(nonce, token))) return false;
      } catch {
        // The device id couldn't be read (a locked phone): kept for the next register.
        waiting.set(nonce, waiting.get(nonce) ?? d.now());
        return false;
      }
      await register();
      return true;
    },

    /** Before sign-out: this phone stops getting the account's pushes. Best effort, never throws. */
    async remove(): Promise<void> {
      // A register still running would otherwise POST after this DELETE and keep the phone on
      // this account; the next account then gets its own register, not this one's.
      await running?.catch(() => undefined);
      let token = lastToken;
      try {
        // Registered at an earlier launch but not this one (offline, refused): still remove it.
        token ??= await d.token();
        if (token === null) return;
        const body = { token, device_id: await d.deviceId() };
        const r = await d.api.request(PATH, { method: 'DELETE', body, schema: done });
        if (r.ok) {
          lastToken = null;
          removed = true;
        }
      } catch {
        // Sign-out goes on regardless.
      }
    },

    /**
     * After the session is gone (expired, revoked, or a chosen removal that failed): the same
     * DELETE with no Authorization, which the server matches by the device id's hash. Tried once,
     * never throws, never retried; the device id is kept (it proves this install next time). Calls
     * while one runs share it. It is always sent: the next account's register waits for it, so it
     * can never remove that account's row, and nothing cancels it (a failed or stray register would
     * otherwise leave the old account's token bound).
     */
    removeSignedOut(): Promise<void> {
      if (removed) return Promise.resolve();
      signedOutRemoval ??= removeWithoutSession().finally(() => {
        signedOutRemoval = null;
      });
      return signedOutRemoval;
    },
  };
}

export type PushRegistration = ReturnType<typeof createPushRegistration>;
