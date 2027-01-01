import * as Crypto from 'expo-crypto';
import { z } from 'zod';

import { clock } from '@/shared/api/instance';
import type { KeyValue } from '@/shared/lib/kv';
import { plainKv } from '@/shared/platform/storage';

// The key a confirmed withdrawal is sent under, kept until we know how it ended. If the answer is
// lost, or the app is closed, the same amount goes out under the same key, and the server moves
// the money once. It holds no name, account or card: who (an id), how much, and a random key.
//
// Not wiped on sign-out, on purpose: being signed out is one way an answer gets lost, and a new
// key after signing back in could send the money twice. Deleting the account does wipe it.

const KEY = 'bh.intents';
/**
 * When each key was last used. On its own: an older version of the app drops entries it can't read,
 * and after an update is rolled back that would lose the keys.
 */
const TIMES = 'bh.intentTimes';
const record = z.record(z.string(), z.unknown());
const keptKey = z.string().regex(/^[A-Za-z0-9_-]{8,100}$/);
const time = z.number();

export function createIntentStore(kv: KeyValue, newKey: () => string, now: () => number) {
  // One at a time: two reads at once would each write back without the other's key.
  let queue: Promise<unknown> = Promise.resolve();
  const enqueue = <T>(op: () => Promise<T>): Promise<T> => {
    const run = queue.then(op);
    queue = run.catch(() => undefined);
    return run;
  };
  async function read<T>(from: string, entry: z.ZodType<T>): Promise<Record<string, T>> {
    // A read that fails throws: a kept key we can't see must not be replaced.
    const raw = await kv.get(from);
    if (raw === null) return {};
    try {
      const p = record.safeParse(JSON.parse(raw));
      if (!p.success) return {};
      // One at a time: a damaged entry never takes the others with it.
      return Object.fromEntries(
        Object.entries(p.data).flatMap(([name, v]) => {
          const one = entry.safeParse(v);
          return one.success ? [[name, one.data]] : [];
        }),
      );
    } catch {
      return {};
    }
  }
  /** Keeps only these names. */
  async function keepOnly(wanted: (name: string) => boolean): Promise<void> {
    const keep = (all: Record<string, unknown>) =>
      JSON.stringify(Object.fromEntries(Object.entries(all).filter(([name]) => wanted(name))));
    await kv.set(KEY, keep(await read(KEY, keptKey)));
    await kv.set(TIMES, keep(await read(TIMES, time))).catch(() => undefined);
  }
  const nameOf = (userId: string, what: string) => `${userId}:${what}`;
  return {
    /**
     * The key, on disk before it is returned. Throws when it can't be kept: then nothing may be
     * sent. `isNew` false: it was sent before and we never learned how that ended.
     */
    open(userId: string, what: string): Promise<{ key: string; isNew: boolean }> {
      return enqueue(async () => {
        const name = nameOf(userId, what);
        const all = await read(KEY, keptKey);
        const kept = all[name];
        const key = kept ?? newKey();
        if (kept === undefined) await kv.set(KEY, JSON.stringify({ ...all, [name]: key }));
        // Every time it is used. Without it the key still counts, as one used just now.
        await read(TIMES, time)
          .then((times) => kv.set(TIMES, JSON.stringify({ ...times, [name]: now() })))
          .catch(() => undefined);
        return { key, isNew: kept === undefined };
      });
    },
    /** Only on a definite answer: forgetting a key too soon is how money is sent twice. */
    close(userId: string, what: string): Promise<void> {
      return enqueue(() => keepOnly((name) => name !== nameOf(userId, what)));
    },
    /** What this person asked for and never got an answer to, and when they last asked. */
    unanswered(userId: string): Promise<{ what: string; at: number }[]> {
      return enqueue(async () => {
        const mine = nameOf(userId, '');
        const times = await read(TIMES, time).catch((): Record<string, number> => ({}));
        return Object.keys(await read(KEY, keptKey)).flatMap((name) =>
          name.startsWith(mine)
            ? [{ what: name.slice(mine.length), at: times[name] ?? now() }]
            : [],
        );
      });
    },
    /** Their account is gone, and their wallet with it. */
    forget(userId: string): Promise<void> {
      return enqueue(() => keepOnly((name) => !name.startsWith(nameOf(userId, ''))));
    },
  };
}

export const intentStore = createIntentStore(
  plainKv,
  () => Crypto.randomUUID(),
  () => clock.serverNow(),
);
