import * as Crypto from 'expo-crypto';
import { z } from 'zod';

import type { KeyValue } from '@/shared/lib/kv';
import { plainKv } from '@/shared/platform/storage';

// The key a confirmed withdrawal is sent under, kept until we know how it ended. If the answer is
// lost, or the app is closed, the same amount goes out under the same key, and the server moves
// the money once. It holds no name, account or card: who (an id), how much, and a random key.
//
// Not wiped on sign-out, on purpose: being signed out is one way an answer gets lost, and a new
// key after signing back in could send the money twice.

const KEY = 'bh.intents';
const record = z.record(z.string(), z.unknown());
const keptKey = z.string().regex(/^[A-Za-z0-9_-]{8,100}$/);

export function createIntentStore(kv: KeyValue, newKey: () => string) {
  // One at a time: two reads at once would each write back without the other's key.
  let queue: Promise<unknown> = Promise.resolve();
  const enqueue = <T>(op: () => Promise<T>): Promise<T> => {
    const run = queue.then(op);
    queue = run.catch(() => undefined);
    return run;
  };
  async function read(): Promise<Record<string, string>> {
    // A read that fails throws: a kept key we can't see must not be replaced.
    const raw = await kv.get(KEY);
    if (raw === null) return {};
    try {
      const p = record.safeParse(JSON.parse(raw));
      if (!p.success) return {};
      // One at a time: a damaged entry never takes the others' keys with it.
      return Object.fromEntries(
        Object.entries(p.data).flatMap(([name, v]) => {
          const key = keptKey.safeParse(v);
          return key.success ? [[name, key.data]] : [];
        }),
      );
    } catch {
      return {};
    }
  }
  const nameOf = (userId: string, what: string) => `${userId}:${what}`;
  return {
    /**
     * The key, on disk before it is returned. Throws when it can't be kept: then nothing may be
     * sent. `isNew` false: it was sent before and we never learned how that ended.
     */
    open(userId: string, what: string): Promise<{ key: string; isNew: boolean }> {
      return enqueue(async () => {
        const all = await read();
        const kept = all[nameOf(userId, what)];
        if (kept !== undefined) return { key: kept, isNew: false };
        const key = newKey();
        await kv.set(KEY, JSON.stringify({ ...all, [nameOf(userId, what)]: key }));
        return { key, isNew: true };
      });
    },
    /** Only on a definite answer: forgetting a key too soon is how money is sent twice. */
    close(userId: string, what: string): Promise<void> {
      return enqueue(async () => {
        const name = nameOf(userId, what);
        const kept = Object.entries(await read()).filter(([k]) => k !== name);
        await kv.set(KEY, JSON.stringify(Object.fromEntries(kept)));
      });
    },
  };
}

export const intentStore = createIntentStore(plainKv, () => Crypto.randomUUID());
