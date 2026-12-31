import { balanceStore, createBalanceStore, type SavedBalance } from '../balanceStore';
import type { Activity } from '@/features/customer/schemas/balance';
import { runAlwaysWipes } from '@/shared/lib/signOutGuard';

jest.mock('@/shared/platform/storage', () => ({
  plainKv: jest.requireActual<typeof import('@/shared/lib/kv')>('@/shared/lib/kv').memoryKv(),
}));
jest.mock('@/shared/platform/secureStore', () => ({
  secureKv: jest.requireActual<typeof import('@/shared/lib/kv')>('@/shared/lib/kv').memoryKv(),
}));

function memory() {
  const kept = new Map<string, string>();
  return {
    kept,
    getItem: (k: string) => Promise.resolve(kept.get(k) ?? null),
    setItem: (k: string, v: string) => {
      kept.set(k, v);
      return Promise.resolve();
    },
    removeItem: (k: string) => {
      kept.delete(k);
      return Promise.resolve();
    },
  };
}
const entry = (over: Partial<Activity>): Activity => ({
  id: 'e1',
  kind: 'refund',
  title: 'Lagoon House',
  detail: 'Refund',
  photo_url: null,
  poster: false,
  amount: 52500,
  status: 'done',
  created_at: '2026-12-26T13:15:00Z',
  reference: 'BH-7F3A-29CD',
  ...over,
});
const saved = (entries: Activity[] = []): SavedBalance => ({
  savedAt: 1000,
  balance: {
    balance: 52500,
    locked: false,
    known: { spendable: 52500, on_hold: 0, owed: 0 },
    vendor: false,
  },
  entries,
});

it('gives back what was saved, only to the same person', async () => {
  const store = createBalanceStore(memory());
  await store.save('u1', saved([entry({})]), store.generation());
  expect(await store.load('u1')).toEqual(saved([entry({ reference: '' })]));
  expect(await store.load('u2')).toBeNull();
});

it('keeps no bank name, account or card digits', async () => {
  const at = memory();
  const store = createBalanceStore(at);
  await store.save(
    'u1',
    saved([
      entry({
        kind: 'withdrawal',
        title: 'GTBank ••••4821 and your card ••••4081',
        detail: 'Withdrawal',
      }),
      entry({ kind: 'added', title: 'Money added', detail: 'By card ••••4081' }),
    ]),
    store.generation(),
  );
  expect(JSON.stringify([...at.kept])).not.toMatch(/GTBank|4821|4081|BH-/);
  expect((await store.load('u1'))?.entries.map((e) => [e.title, e.detail])).toEqual([
    ['Withdrawal', null],
    ['Money added', 'By card'],
  ]);
});

it('a save that started before signing out never lands after it', async () => {
  const store = createBalanceStore(memory());
  const before = store.generation();
  await store.wipe();
  await store.save('u1', saved(), before);
  expect(await store.load('u1')).toBeNull();
});

it('something unreadable is the same as nothing saved', async () => {
  const at = memory();
  const store = createBalanceStore(at);
  await store.save('u1', saved(), store.generation());
  for (const k of at.kept.keys()) at.kept.set(k, '{broken');
  expect(await store.load('u1')).toBeNull();
});

it('is wiped on every sign-out', async () => {
  await balanceStore.save('u1', saved(), balanceStore.generation());
  expect(await balanceStore.load('u1')).not.toBeNull();
  await runAlwaysWipes();
  expect(await balanceStore.load('u1')).toBeNull();
});
