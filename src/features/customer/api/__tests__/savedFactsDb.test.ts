import {
  createSavedFactsDb,
  type FactsClient,
  type FactsQuery,
} from '@/features/customer/api/savedFactsDb';

jest.mock('@/shared/supabase/client', () => ({ supabase: {} }));

type Answer = { data: unknown; error?: { code?: string } | null };
function fake(answer: (ids: readonly string[]) => Answer) {
  const calls: { table: string; ids: readonly string[]; eq: string[][] }[] = [];
  const client: FactsClient = {
    from: (table) => ({
      select: () => ({
        in: (_c, ids) => {
          const call = { table, ids, eq: [] as string[][] };
          calls.push(call);
          const a = answer(ids);
          const q: FactsQuery = Object.assign(
            Promise.resolve({ data: a.data, error: a.error ?? null, status: 200 }),
            {
              eq: (c: string, v: string) => {
                call.eq.push([c, v]);
                return q;
              },
            },
          );
          return q;
        },
      }),
    }),
  };
  return { db: createSavedFactsDb(client), calls };
}

it('reads only public events and active apartments, as their pages do', async () => {
  const { db, calls } = fake(() => ({ data: [] }));
  await db.events(['e1']);
  await db.apartments(['a1']);
  await db.hotels(['h1']);
  expect(calls).toEqual([
    {
      table: 'listings',
      ids: ['e1'],
      eq: [
        ['category', 'events'],
        ['visibility', 'public'],
      ],
    },
    { table: 'serviced_apartments', ids: ['a1'], eq: [['status', 'active']] },
    { table: 'hotels_with_pricing', ids: ['h1'], eq: [] },
  ]);
});

it('knows what it asked for, and never calls an unreadable row missing', async () => {
  const { db } = fake(() => ({ data: [{ id: 'h1', name: 'One' }, { id: 'h2' }, { id: 3 }] }));
  const r = await db.hotels(['h1', 'h2', 'h3']);
  if (!r.ok) throw new Error('expected rows');
  expect(r.value.rows.get('h1')).toMatchObject({ name: 'One', min_room_price: null });
  expect(r.value.asked.has('h3')).toBe(true);
  expect(r.value.rows.has('h3')).toBe(false);
});

it('asks in groups of 100, and one failed group fails the read', async () => {
  const ids = Array.from({ length: 250 }, (_, i) => `h${String(i)}`);
  const good = fake((c) => ({ data: c.map((id) => ({ id })) }));
  const r = await good.db.hotels(ids);
  expect(good.calls.map((c) => c.ids.length)).toEqual([100, 100, 50]);
  expect(r.ok && r.value.rows.size).toBe(250);
  const bad = fake((c) =>
    c.length === 50 ? { data: null, error: { code: '57014' } } : { data: [] },
  );
  expect((await bad.db.hotels(ids)).ok).toBe(false);
});
