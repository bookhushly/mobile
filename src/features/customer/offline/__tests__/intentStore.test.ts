import { createIntentStore } from '@/features/customer/offline/intentStore';
import { memoryKv } from '@/shared/lib/kv';

const WHAT = 'withdraw:40000';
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
