import { createTopupStore } from '@/features/customer/offline/topupStore';
import { memoryKv } from '@/shared/lib/kv';

const T = { id: 't1', amount: 20000, method: 'card' };
const DAY = 86_400_000;

it('keeps what was started for each person, until it is dropped', async () => {
  const kv = memoryKv();
  await createTopupStore(kv, () => 0).put('u1', T);
  const s = createTopupStore(kv, () => DAY);
  await s.put('u2', { ...T, id: 't2' });
  expect((await s.list('u1')).map((t) => t.id)).toEqual(['t1']);
  await s.drop('u1', 't1');
  expect(await s.list('u1')).toEqual([]);
  expect(await s.list('u2')).toHaveLength(1);
});

it('forgets one the server has long ended', async () => {
  const kv = memoryKv();
  await createTopupStore(kv, () => 0).put('u1', T);
  expect(await createTopupStore(kv, () => 8 * DAY).list('u1')).toEqual([]);
});

it('loses none when two are written at once', async () => {
  const s = createTopupStore(memoryKv(), () => 0);
  await Promise.all([s.put('u1', T), s.put('u1', { ...T, id: 't2' })]);
  expect(await s.list('u1')).toHaveLength(2);
});

it('throws when it can’t be kept', async () => {
  const full = { ...memoryKv(), set: () => Promise.reject(new Error('disk full')) };
  await expect(createTopupStore(full, () => 0).put('u1', T)).rejects.toThrow();
});
