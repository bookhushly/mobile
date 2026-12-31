import { z } from 'zod';

import { clock } from '@/shared/api/instance';
import type { KeyValue } from '@/shared/lib/kv';
import { registerAlwaysWipe } from '@/shared/lib/signOutGuard';
import { plainKv } from '@/shared/platform/storage';

// Top-ups started on this phone, kept until the server says how each ended: if the app is closed
// while Paystack's page is open, the next start asks about it (`useResumePayments`). Only an id,
// an amount and a way to pay; never the page's address, which shows an email. Wiped on every
// sign-out: money that was paid is still added, with or without this phone asking.

const KEY = 'bh.topups';
/** The server ends one that wasn't paid after 72 hours. */
const TTL_MS = 7 * 24 * 3_600_000;
const MAX = 20;

const started = z.object({ id: z.string().min(1), amount: z.number(), method: z.string() });
export type Started = z.infer<typeof started>;
const record = z.array(started.extend({ userId: z.string(), at: z.number() }));
type Row = z.infer<typeof record>[number];

export function createTopupStore(kv: KeyValue, now: () => number) {
  // One at a time: two writes at once would each put back a list without the other's.
  let queue: Promise<unknown> = Promise.resolve();
  const enqueue = <T>(op: () => Promise<T>): Promise<T> => {
    const run = queue.then(op);
    queue = run.catch(() => undefined);
    return run;
  };
  async function read(): Promise<Row[]> {
    try {
      const p = record.safeParse(JSON.parse((await kv.get(KEY)) ?? '[]'));
      return p.success ? p.data.filter((r) => now() - r.at < TTL_MS) : [];
    } catch {
      return [];
    }
  }
  const same = (r: Row, userId: string, id: string) => r.userId === userId && r.id === id;
  return {
    list: (userId: string): Promise<Started[]> =>
      enqueue(async () => (await read()).filter((r) => r.userId === userId)),
    /** Throws when it can't be kept: then Paystack's page isn't opened. */
    put: (userId: string, { id, amount, method }: Started): Promise<void> =>
      enqueue(async () => {
        const others = (await read()).filter((r) => !same(r, userId, id));
        const all = [{ userId, id, amount, method, at: now() }, ...others].slice(0, MAX);
        await kv.set(KEY, JSON.stringify(all));
      }),
    drop: (userId: string, id: string): Promise<void> =>
      enqueue(async () => {
        await kv.set(KEY, JSON.stringify((await read()).filter((r) => !same(r, userId, id))));
      }),
    wipe: (): Promise<void> => enqueue(() => kv.delete(KEY)),
  };
}

export const topupStore = createTopupStore(plainKv, () => clock.serverNow());

registerAlwaysWipe(() => topupStore.wipe());
