import { err } from '@/shared/lib/result';

import {
  classify,
  isTransient,
  mayHaveCommitted,
  replayOf,
  type ScanOutcome,
  type ScanResponse,
} from './outcome';
import type { TicketCode } from './parseTicketCode';

export type EnqueueResult = 'queued' | 'inFlight' | 'replayed' | 'cooldown';

export type ScanQueueDeps = {
  submit: (code: TicketCode, printKey: string | null) => Promise<ScanResponse>;
  onResult: (code: TicketCode, outcome: ScanOutcome, printKey: string | null) => void;
  // Server clock: only for uncertainSince, which is compared with the server's checked_in_at.
  now: () => number;
  // Monotonic local clock: cooldowns must not move when the server offset is re-derived.
  localNow: () => number;
  random: () => number;
  sleep: (ms: number) => Promise<void>;
  concurrency?: number;
  // Retries for network/429/5xx. A timeout already cost a full timeout, so it gets fewer.
  maxRetries?: number;
  maxTimeoutRetries?: number;
  cooldownMs?: number;
  maxSettled?: number;
  /** Phase 2a: the phone's own decision when the server can't be reached. Throwing = none. */
  fallback?: (code: TicketCode, printKey: string | null) => Promise<ScanOutcome>;
  /** Degraded connection: decide locally first instead of waiting on the server. */
  skipOnline?: () => boolean;
  /** Every non-transient server answer; lets the offline list learn from live scans. */
  onLive?: (code: TicketCode, outcome: ScanOutcome) => void;
};

// One presentation: a static code and its printed key (none = the bare original). A reissued
// ticket's old and current prints are different presentations, so refusing the old one never holds
// back the new one. Rotating codes carry no key. The key stays in memory only; never log it.
type PresentationKey = string;
const presentationKey = (code: TicketCode, printKey: string | null): PresentationKey =>
  code.startsWith('BH') ? code : `${code}#${printKey ?? ''}`;

// Port of web lib/scan/queue.js: queue, don't drop; de-dupe on the code (and printed version);
// replay settled codes.
// Differences: the queue (not the API client) owns retries because the scan POST is not
// idempotent, and it tracks when an attempt may have committed (see classify's uncertainSince).
// Phase 2a: when the server can't be reached, `fallback` decides on the phone.
export function createScanQueue(deps: ScanQueueDeps) {
  const concurrency = deps.concurrency ?? 3;
  const maxRetries = deps.maxRetries ?? 2;
  const maxTimeoutRetries = deps.maxTimeoutRetries ?? 1;
  const cooldownMs = deps.cooldownMs ?? 2_000;
  const maxSettled = deps.maxSettled ?? 5_000;

  let generation = 0;
  let active = 0;
  const waiting: { code: TicketCode; printKey: string | null }[] = [];
  const pending = new Set<PresentationKey>();
  const settled = new Map<PresentationKey, ScanOutcome>();
  // By code: an attempt that may have committed admitted the ticket, whichever print was shown.
  const uncertain = new Map<TicketCode, number>();
  const cooldownUntil = new Map<PresentationKey, number>();

  function emit(code: TicketCode, outcome: ScanOutcome, printKey: string | null) {
    try {
      deps.onResult(code, outcome, printKey);
    } catch {
      // A throwing consumer must not stall the door.
    }
  }

  // Sliding: every camera sighting pushes the end forward, so a code held in view stays one presentation.
  function startCooldown(key: PresentationKey) {
    const now = deps.localNow();
    cooldownUntil.set(key, now + cooldownMs);
    if (cooldownUntil.size > 1_000) {
      for (const [k, until] of cooldownUntil) if (until <= now) cooldownUntil.delete(k);
    }
  }

  function remember(key: PresentationKey, outcome: ScanOutcome) {
    settled.delete(key);
    settled.set(key, outcome);
    if (settled.size > maxSettled) {
      const oldest = settled.keys().next();
      if (!oldest.done) settled.delete(oldest.value);
    }
  }

  async function submitSafely(code: TicketCode, printKey: string | null): Promise<ScanResponse> {
    try {
      return await deps.submit(code, printKey);
    } catch {
      return err({ kind: 'network' });
    }
  }

  type RunResult = { outcome: ScanOutcome; uncertainSince: number | null };

  async function local(code: TicketCode, printKey: string | null): Promise<ScanOutcome | null> {
    if (deps.fallback === undefined) return null;
    try {
      return await deps.fallback(code, printKey);
    } catch {
      return null;
    }
  }

  function live(code: TicketCode, outcome: ScanOutcome) {
    try {
      deps.onLive?.(code, outcome);
    } catch {
      // Learning is best effort.
    }
  }

  // Unreachable server only: a 429 means it is reachable, and a refusal is the server's answer.
  const unreachable = (res: ScanResponse) =>
    !res.ok &&
    (res.error.kind === 'network' ||
      res.error.kind === 'timeout' ||
      res.error.kind === 'unavailable');

  // Resolves null when a reset happened mid-run: a stale run must not submit again.
  async function run(
    code: TicketCode,
    printKey: string | null,
    gen: number,
  ): Promise<RunResult | null> {
    let uncertainSince = uncertain.get(code) ?? null;
    if (deps.skipOnline?.() === true) {
      const o = await local(code, printKey);
      if (gen !== generation) return null;
      // No offline list this app can read (none on the phone, or one from a newer app version):
      // the server is still the only one who can answer.
      const serverOnly =
        o?.kind === 'couldntCheck' && (o.cause === 'noOfflineList' || o.cause === 'appOutdated');
      if (o !== null && !serverOnly) {
        return { outcome: o, uncertainSince };
      }
    }
    let timeouts = 0;
    for (let attempt = 0; ; attempt++) {
      if (gen !== generation) return null;
      const startedAt = deps.now();
      const res = await submitSafely(code, printKey);
      const outcome = classify(res, { uncertainSince });
      if (mayHaveCommitted(res)) uncertainSince ??= startedAt;
      if (!res.ok && res.error.kind === 'timeout') timeouts += 1;
      const retry = isTransient(res) && attempt < maxRetries && timeouts <= maxTimeoutRetries;
      if (!retry) {
        if (!isTransient(res)) live(code, outcome);
        if (unreachable(res)) {
          const o = await local(code, printKey);
          if (gen !== generation) return null;
          if (o !== null) return { outcome: o, uncertainSince };
        }
        return { outcome, uncertainSince };
      }
      await deps.sleep(400 * (attempt + 1) + Math.floor(deps.random() * 200));
      if (gen !== generation) return null;
    }
  }

  function drain() {
    while (active < concurrency) {
      const next = waiting.shift();
      if (next === undefined) return;
      const { code } = next;
      const key = presentationKey(code, next.printKey);
      active += 1;
      const gen = generation;
      const failed: RunResult = {
        outcome: { kind: 'couldntCheck', cause: 'network' },
        uncertainSince: uncertain.get(code) ?? null,
      };
      void run(code, next.printKey, gen)
        .catch(() => failed)
        .then((result) => {
          if (result === null || gen !== generation) return;
          const { outcome, uncertainSince } = result;
          active -= 1;
          pending.delete(key);
          if (outcome.kind === 'admitted' || outcome.kind === 'used') {
            remember(key, outcome);
            uncertain.delete(code);
          } else if (outcome.kind === 'couldntCheck' && uncertainSince !== null) {
            uncertain.set(code, uncertainSince);
          }
          startCooldown(key);
          emit(code, outcome, next.printKey);
          drain();
        });
    }
  }

  return {
    /** A retry passes the key of the scan it repeats; the default is the bare code. */
    enqueue(
      code: TicketCode,
      opts: { manual?: boolean; printKey?: string | null } = {},
    ): EnqueueResult {
      const printKey = opts.printKey ?? null;
      const key = presentationKey(code, printKey);
      if (pending.has(key)) return 'inFlight';
      const until = cooldownUntil.get(key);
      if (opts.manual !== true && until !== undefined && deps.localNow() < until) {
        startCooldown(key);
        return 'cooldown';
      }
      const s = settled.get(key);
      if (s) {
        startCooldown(key);
        emit(code, replayOf(s), printKey);
        return 'replayed';
      }
      pending.add(key);
      waiting.push({ code, printKey });
      drain();
      return 'queued';
    },
    /** A camera sighting that is otherwise ignored (the code is on screen): keep its cooldown sliding. */
    touch(code: TicketCode, printKey: string | null) {
      startCooldown(presentationKey(code, printKey));
    },
    pendingCount: () => pending.size,
    reset() {
      generation += 1;
      active = 0;
      waiting.length = 0;
      pending.clear();
      settled.clear();
      uncertain.clear();
      cooldownUntil.clear();
    },
  };
}

export type ScanQueue = ReturnType<typeof createScanQueue>;
