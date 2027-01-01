import { createIntentStore as create } from '@/features/customer/offline/intentStore';
import { memoryKv, type KeyValue } from '@/shared/lib/kv';

jest.mock('@/shared/api/instance', () => ({ clock: { serverNow: () => 0 } }));

const WHAT = 'withdraw:40000';
const NOW = 1_000_000;
const createIntentStore = (kv: KeyValue, newKey: () => string) => create(kv, newKey, () => NOW);
function keys() {
  let n = 0;
  return () => `key-0000000${String(++n)}`;
}

it('gives the same key after the app was closed on a lost answer', async () => {
  const kv = memoryKv();
  const newKey = keys();
  expect(await createIntentStore(kv, newKey).open('u1', WHAT)).toEqual({
    key: 'key-00000001',
    isNew: true,
  });
  expect(await createIntentStore(kv, newKey).open('u1', WHAT)).toEqual({
    key: 'key-00000001',
    isNew: false,
  });
});

it('has the key on disk before it hands it over, and hands nothing over when it can’t', async () => {
  const kv = memoryKv();
  const { key } = await createIntentStore(kv, keys()).open('u1', WHAT);
  expect(JSON.stringify(kv.dump())).toContain(key);
  const full = { ...memoryKv(), set: () => Promise.reject(new Error('disk full')) };
  await expect(createIntentStore(full, keys()).open('u1', WHAT)).rejects.toThrow();
  const unreadable = { ...memoryKv(), get: () => Promise.reject(new Error('locked')) };
  await expect(createIntentStore(unreadable, keys()).open('u1', WHAT)).rejects.toThrow();
});

it('keeps other amounts and other people apart, also when asked at once', async () => {
  const s = createIntentStore(memoryKv(), keys());
  const [a, b, c, again] = await Promise.all([
    s.open('u1', WHAT),
    s.open('u1', 'withdraw:20000'),
    s.open('u2', WHAT),
    s.open('u1', WHAT),
  ]);
  expect(new Set([a.key, b.key, c.key]).size).toBe(3);
  expect(again.key).toBe(a.key);
});

it('makes a new key once a definite answer closed the last one', async () => {
  const s = createIntentStore(memoryKv(), keys());
  const first = await s.open('u1', WHAT);
  await s.close('u1', WHAT);
  expect((await s.open('u1', WHAT)).key).not.toBe(first.key);
});

it('starts again from rubbish on disk', async () => {
  const kv = memoryKv();
  await kv.set('bh.intents', '<html>');
  expect((await createIntentStore(kv, keys()).open('u1', WHAT)).isNew).toBe(true);
});

it('a damaged entry doesn’t take the other keys with it', async () => {
  const kv = memoryKv();
  await kv.set('bh.intents', JSON.stringify({ 'u1:withdraw:40000': 'key-kept-01', 'u1:x': 7 }));
  expect(await createIntentStore(kv, keys()).open('u1', WHAT)).toEqual({
    key: 'key-kept-01',
    isNew: false,
  });
});

it('keeps the keys as an older version reads them, so a rolled-back update can’t lose one', async () => {
  const kv = memoryKv();
  const { key } = await createIntentStore(kv, keys()).open('u1', WHAT);
  expect(JSON.parse(kv.dump()['bh.intents'] ?? '')).toEqual({ [`u1:${WHAT}`]: key });
});

it('lists what one person never got an answer to, and when they last asked', async () => {
  const kv = memoryKv();
  let now = 1000;
  const s = create(kv, keys(), () => now);
  const first = await s.open('u1', WHAT);
  await s.open('u2', 'withdraw:20000');
  now = 5000;
  expect(await s.open('u1', WHAT)).toEqual({ key: first.key, isNew: false });
  expect(await s.unanswered('u1')).toEqual([{ what: WHAT, at: 5000 }]);
  // The time went missing: it counts as just now, so they are warned.
  await kv.delete('bh.intentTimes');
  now = 9000;
  expect(await s.unanswered('u1')).toEqual([{ what: WHAT, at: 9000 }]);
  await s.close('u1', WHAT);
  expect(await s.unanswered('u1')).toEqual([]);
});

it('a time that can’t be saved never costs the key', async () => {
  const kv = memoryKv();
  const s = createIntentStore(
    {
      ...kv,
      set: (k, v) => (k === 'bh.intentTimes' ? Promise.reject(new Error('full')) : kv.set(k, v)),
    },
    keys(),
  );
  const { key } = await s.open('u1', WHAT);
  expect(await s.open('u1', WHAT)).toEqual({ key, isNew: false });
});

it('forgets everything of a deleted account, and nobody else’s', async () => {
  const kv = memoryKv();
  const s = createIntentStore(kv, keys());
  await s.open('u1', WHAT);
  await s.open('u1', 'add:20000:card');
  const other = await s.open('u2', WHAT);
  await s.forget('u1');
  expect(JSON.stringify(kv.dump())).not.toContain('u1:');
  expect(await s.open('u2', WHAT)).toEqual({ key: other.key, isNew: false });
});
