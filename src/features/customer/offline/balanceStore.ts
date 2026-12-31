import { z } from 'zod';

import { activity, type Activity, type Balance } from '@/features/customer/schemas/balance';
import { registerAlwaysWipe } from '@/shared/lib/signOutGuard';
import { secureKv } from '@/shared/platform/secureStore';
import { plainKv } from '@/shared/platform/storage';
import { createEncryptedStore } from '@/shared/supabase/encryptedStore';

// The last balance and the newest entries, shown with their time when there is no connection.
// Encrypted, one person at a time, and without a bank's name, an account or a card's digits.
// Not `offline/wallet.ts`: that is the saved tickets.

type Store = {
  getItem(k: string): Promise<string | null>;
  setItem(k: string, v: string): Promise<void>;
  removeItem(k: string): Promise<void>;
};

const KEY = 'bh.balance';
const MAX_ENTRIES = 30;

const savedSchema = z.object({
  userId: z.string(),
  savedAt: z.number(),
  balance: z.object({
    balance: z.number(),
    locked: z.boolean(),
    known: z.object({ spendable: z.number(), on_hold: z.number(), owed: z.number() }).nullable(),
    vendor: z.boolean(),
  }) satisfies z.ZodType<Balance>,
  entries: z.array(activity),
});
export type SavedBalance = Omit<z.infer<typeof savedSchema>, 'userId'>;

const digits = / ?•+\d*/g;
function withoutBank(e: Activity): Activity {
  const to = e.kind === 'withdrawal' ? { title: 'Withdrawal', detail: null } : {};
  return {
    ...e,
    title: e.title.replace(digits, ''),
    detail: e.detail === null ? null : e.detail.replace(digits, ''),
    ...to,
    reference: '',
  };
}

export function createBalanceStore(store: Store) {
  // One write at a time, in call order. A wipe moves `generation`, so a save whose data was read
  // before a sign-out is dropped when its turn comes.
  let queue: Promise<void> = Promise.resolve();
  let generation = 0;
  const enqueue = (op: () => Promise<void>): Promise<void> => {
    const run = queue.then(op);
    queue = run.catch(() => undefined);
    return run;
  };
  return {
    /** Taken when the data to save starts loading. */
    generation: (): number => generation,
    save(userId: string, saved: SavedBalance, gen: number): Promise<void> {
      const entries = saved.entries.slice(0, MAX_ENTRIES).map(withoutBank);
      const text = JSON.stringify({ userId, ...saved, entries });
      return enqueue(async () => {
        if (gen === generation) await store.setItem(KEY, text);
      });
    },
    /** Null when nothing is saved for this person, or it can't be read. */
    async load(userId: string): Promise<SavedBalance | null> {
      try {
        const raw = await store.getItem(KEY);
        const p = savedSchema.safeParse(raw === null ? null : JSON.parse(raw));
        if (!p.success || p.data.userId !== userId) return null;
        const { savedAt, balance, entries } = p.data;
        return { savedAt, balance, entries };
      } catch {
        return null;
      }
    },
    wipe(): Promise<void> {
      generation += 1;
      return enqueue(() => store.removeItem(KEY));
    },
  };
}

export const balanceStore = createBalanceStore(
  createEncryptedStore({
    secure: secureKv,
    plain: plainKv,
    randomBytes: (n) => crypto.getRandomValues(new Uint8Array(n)),
    storageKey: KEY,
    marker: `${KEY}.installed`,
  }),
);

// Registered on import; src/app/_layout.tsx imports this so a sign-out always clears it.
registerAlwaysWipe(() => balanceStore.wipe());
