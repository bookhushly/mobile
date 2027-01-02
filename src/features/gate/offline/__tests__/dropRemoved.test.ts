import { dropRemoved } from '@/features/gate/offline/dropRemoved';
import { gateDb } from '@/features/gate/offline/gateDb';
import type { DbRes } from '@/shared/lib/dbError';

jest.mock('@/features/gate/offline/gateDb', () => ({
  gateDb: jest.fn(),
  hasGateDb: () => Promise.resolve(true),
}));

const drop = jest.fn(() => Promise.resolve());
const setup = (unsynced: string[] = []) => {
  drop.mockClear();
  jest.mocked(gateDb).mockResolvedValue({
    roster: {
      readyEvents: () =>
        Promise.resolve(['mine', 'gone'].map((id) => ({ id, title: null, eventDate: null }))),
      drop,
    },
    outbox: { hasUnsynced: (id: string) => Promise.resolve(unsynced.includes(id)) },
  } as unknown as Awaited<ReturnType<typeof gateDb>>);
};
const says = (r: DbRes) => ({ isListingScanner: jest.fn(() => Promise.resolve(r)) });
const LIVE = new Set(['mine']);

it('drops the list of an event this person was taken off', async () => {
  setup();
  const db = says({ data: false, error: null });
  expect(await dropRemoved('u1', LIVE, db)).toBe(1);
  expect(drop.mock.calls).toEqual([['gone']]);
  expect(db.isListingScanner.mock.calls).toEqual([['gone', 'u1']]);
});

it.each<[string, DbRes]>([
  ['the server still lets them in', { data: true, error: null }],
  ['the answer never came', { data: null, error: { status: 0 } }],
  ['the answer makes no sense', { data: null, error: null }],
])('keeps it when %s', async (_why, r) => {
  setup();
  expect(await dropRemoved('u1', LIVE, says(r))).toBe(0);
  expect(drop).not.toHaveBeenCalled();
});

it('keeps it while admissions from it are unsent', async () => {
  setup(['gone']);
  expect(await dropRemoved('u1', LIVE, says({ data: false, error: null }))).toBe(0);
  expect(drop).not.toHaveBeenCalled();
});
