import type { z } from 'zod';

import type { Clock } from '@/shared/lib/clock';
import { errorFromResponse, isRetryable, type ApiError } from '@/shared/lib/errors';
import { log } from '@/shared/lib/log';
import { err, ok, type Result } from '@/shared/lib/result';

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

/** A path without its query (a search can carry what someone typed). */
const bare = (path: string) => path.split('?')[0] ?? path;

/**
 * Dev builds only (log.debug never prints in production): every answer with what the limiter and
 * Vercel's firewall said, so a 429 can be traced to its source (rate limit vs firewall).
 */
function traceResponse(method: Method, path: string, res: Response) {
  log.debug('api', {
    method,
    path: bare(path),
    status: res.status,
    limit: res.headers.get('x-ratelimit-limit'),
    remaining: res.headers.get('x-ratelimit-remaining'),
    mitigated: res.headers.get('x-vercel-mitigated'),
    vercelId: res.headers.get('x-vercel-id'),
  });
}

export type RequestOptions<T> = {
  method?: Method;
  body?: unknown;
  schema: z.ZodType<T>;
  idempotent?: boolean;
  signal?: AbortSignal;
  timeoutMs?: number;
  /** Overrides the client's automatic retries for this call (`0`: none). */
  maxRetries?: number;
  /** `false`: a public route. No token is read or sent, and a 401 is never refreshed. */
  auth?: false;
  /** Extra per-request headers (e.g. `Idempotency-Key`). Never override the headers the client sets itself. */
  headers?: Record<string, string>;
};

export type RefreshOutcome = { token: string } | { failure: 'network' | 'invalid' };

type Deps = {
  baseUrl: string;
  fetchFn: typeof fetch;
  getAccessToken: () => Promise<string | null>;
  refreshSession: () => Promise<RefreshOutcome>;
  clock: Pick<Clock, 'recordServerDate'>;
  appVersion: string;
  platform: string;
  timeoutMs?: number;
  maxRetries?: number;
  sleep?: (ms: number) => Promise<void>;
  random?: () => number;
  onReach?: (reached: boolean) => void;
  /** The server answered 426 `upgrade_required`: this app version is below its minimum. */
  onUpgradeRequired?: () => void;
};

const RESERVED_HEADERS = new Set([
  'accept',
  'authorization',
  'content-type',
  'x-app-version',
  'x-platform',
]);

// Header names are case-insensitive: drop any extra whose lowercased name is one the client owns.
function safeExtras(extra: Record<string, string> | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [name, value] of Object.entries(extra ?? {})) {
    if (!RESERVED_HEADERS.has(name.toLowerCase())) out[name] = value;
  }
  return out;
}

function codeOf(body: unknown): string | null {
  if (typeof body !== 'object' || body === null || !('code' in body)) return null;
  return typeof body.code === 'string' ? body.code : null;
}

/** An answer that has arrived whole: its body is read inside the time limit. */
type Answer = { res: Response; body: unknown };

export function createApiClient(deps: Deps) {
  const timeoutMs = deps.timeoutMs ?? 15_000;
  const maxRetries = deps.maxRetries ?? 2;
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const random = deps.random ?? Math.random;

  // Never awaited and never fatal: a clock problem must not turn a response into "network".
  function recordDate(res: Response) {
    try {
      deps.clock.recordServerDate(res.headers.get('date'));
    } catch {
      // Keep the previous offset.
    }
  }

  // Never fatal: connectivity tracking must not change a request's result.
  function reach(reached: boolean) {
    try {
      deps.onReach?.(reached);
    } catch {
      // Ignore.
    }
  }

  async function once(
    path: string,
    method: Method,
    body: unknown,
    token: string | null,
    outerSignal: AbortSignal | undefined,
    limitMs: number,
    extraHeaders?: Record<string, string>,
  ): Promise<Result<Answer, ApiError>> {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      controller.abort();
    }, limitMs);
    const onOuterAbort = () => {
      controller.abort();
    };
    outerSignal?.addEventListener('abort', onOuterAbort);
    try {
      const headers: Record<string, string> = {
        ...safeExtras(extraHeaders),
        Accept: 'application/json',
        'X-App-Version': deps.appVersion,
        'X-Platform': deps.platform,
      };
      if (token) headers['Authorization'] = `Bearer ${token}`;
      // FormData (uploads) goes as it is: fetch sets the multipart Content-Type with its boundary.
      const form = typeof FormData !== 'undefined' && body instanceof FormData;
      if (body !== undefined && !form) headers['Content-Type'] = 'application/json';
      const init: RequestInit = { method, headers, signal: controller.signal };
      if (body !== undefined) init.body = form ? body : JSON.stringify(body);
      const res = await deps.fetchFn(`${deps.baseUrl}${path}`, init);
      traceResponse(method, path, res);
      recordDate(res);
      const read = await readBody(res, controller.signal);
      reach(res.status < 500);
      return ok({ res, body: read });
    } catch {
      if (outerSignal?.aborted) return err({ kind: 'aborted' });
      reach(false);
      // Only the timer aborts from here on. The error's own name can't say: expo/fetch throws a
      // plain FetchError for an abort too.
      const aborted = controller.signal.aborted;
      log.debug('api', { method, path: bare(path), failed: aborted ? 'timeout' : 'network' });
      return err(aborted ? { kind: 'timeout' } : { kind: 'network' });
    } finally {
      clearTimeout(timer);
      outerSignal?.removeEventListener('abort', onOuterAbort);
    }
  }

  /** null when it isn't JSON. Throws once `signal` aborts: a stalled body must not hang forever. */
  async function readBody(res: Response, signal: AbortSignal): Promise<unknown> {
    const read = res.json().catch(() => null) as Promise<unknown>;
    let stop: () => void = () => undefined;
    const aborted = new Promise<never>((_resolve, reject) => {
      stop = () => {
        reject(new Error('aborted while reading the body'));
      };
      signal.addEventListener('abort', stop);
    });
    try {
      if (signal.aborted) stop();
      return await Promise.race([read, aborted]);
    } finally {
      signal.removeEventListener('abort', stop);
    }
  }

  async function request<T>(path: string, opts: RequestOptions<T>): Promise<Result<T, ApiError>> {
    // The bearer token must only ever go to our own origin.
    if (!path.startsWith('/') || path.startsWith('//')) return err({ kind: 'validation' });
    const method = opts.method ?? 'GET';
    const canRetry = method === 'GET' || opts.idempotent === true;
    const withAuth = opts.auth !== false;
    let token = withAuth ? await deps.getAccessToken() : null;
    let refreshed = false;
    // A revoked refresh token reads as no token while the store still says signed in. Nothing that
    // needs a session may go out without one: event create would answer 201 with no owner.
    if (withAuth && token === null) {
      refreshed = true;
      const next = await deps.refreshSession();
      if ('failure' in next) {
        return err(next.failure === 'network' ? { kind: 'network' } : { kind: 'auth' });
      }
      token = next.token;
    }
    let attempt = 0;

    for (;;) {
      if (opts.signal?.aborted) return err({ kind: 'aborted' });
      const sent = await once(
        path,
        method,
        opts.body,
        token,
        opts.signal,
        opts.timeoutMs ?? timeoutMs,
        opts.headers,
      );
      let failure: ApiError;
      if (!sent.ok) {
        failure = sent.error;
      } else {
        const { res, body } = sent.value;
        if (res.ok) {
          const parsed = opts.schema.safeParse(body);
          return parsed.success ? ok(parsed.data) : err({ kind: 'validation' });
        }
        if (res.status === 401 && withAuth && !refreshed) {
          refreshed = true;
          const next = await deps.refreshSession();
          if ('failure' in next) {
            return err(next.failure === 'network' ? { kind: 'network' } : { kind: 'auth' });
          }
          token = next.token;
          continue;
        }
        // Only the server's own gate, not any proxy or captive portal that answers 426.
        if (res.status === 426 && codeOf(body) === 'upgrade_required') deps.onUpgradeRequired?.();
        failure = errorFromResponse(res.status, body, res.headers);
      }
      const autoRetry =
        isRetryable(failure) &&
        failure.kind !== 'rateLimited' &&
        canRetry &&
        attempt < (opts.maxRetries ?? maxRetries);
      if (!autoRetry) return err(failure);
      attempt += 1;
      await sleep(400 * attempt + Math.floor(random() * 200));
    }
  }

  return { request };
}

export type ApiClient = ReturnType<typeof createApiClient>;
