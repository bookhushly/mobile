import {
  withNewest,
  withOlder,
  type Listed,
} from '@/features/customer/domain/balance/activityPages';
import type { Activity } from '@/features/customer/schemas/balance';

const entry = (id: string, status = 'done'): Activity => ({
  id,
  kind: 'refund',
  title: id,
  detail: null,
  photo_url: null,
  poster: false,
  amount: 1,
  status,
  created_at: '2026-12-31T10:00:00Z',
  reference: id,
});
const all = (...ids: string[]) => ids.map((id) => entry(id));
const ids = (l: Listed) => l.data.map((e) => e.id).join('');
const page = (letters: string, next: string | null) => ({ data: all(...letters.split(',')), next });

it('starts with the newest page', () => {
  expect(withNewest(undefined, page('a,b,c', 'c'))).toEqual({ ...page('a,b,c', 'c'), top: 3 });
});

it('puts new ones on top and keeps the older ones already listed, each once', () => {
  const before: Listed = { ...page('a,b,c,d,e,f', 'f'), top: 3 };
  const after = withNewest(before, page('x,y,a', 'a'));
  expect(ids(after)).toBe('xyabcdef');
  expect(after).toMatchObject({ next: 'f', top: 3 });
});

it('takes the newest word on an entry', () => {
  const before: Listed = { data: [entry('a', 'on_its_way'), ...all('b', 'c')], next: null, top: 2 };
  const after = withNewest(before, page('a,b', 'b'));
  expect(after.data[0]?.status).toBe('done');
  expect(ids(after)).toBe('abc');
  expect(after.next).toBeNull();
});

it('starts again when the two no longer meet, so nothing is missing between them', () => {
  const before: Listed = { ...page('d,e,f', 'f'), top: 3 };
  expect(withNewest(before, page('a,b,c', 'c'))).toEqual({ ...page('a,b,c', 'c'), top: 3 });
});

it('an entry that jumped to the top doesn’t hide the ones between', () => {
  const before: Listed = { ...page('a,b,c,d,e', 'e'), top: 2 };
  // `d` was credited late; `x` and it are new at the top, and `a` still joins the two.
  expect(ids(withNewest(before, page('d,x,a', 'a')))).toBe('dxabce');
  // Nothing says where this page ends in the old list, so it starts again.
  expect(ids(withNewest(before, page('d,x,y', 'y')))).toBe('dxy');
});

it('lets go of one that vanished from the part that was read again', () => {
  const before: Listed = { ...page('a,b,c,d', 'd'), top: 3 };
  expect(ids(withNewest(before, page('a,c', 'c')))).toBe('acd');
});

it('a list that fits one page is only that page', () => {
  const before: Listed = { ...page('a,b,c', null), top: 3 };
  expect(ids(withNewest(before, page('a,b', null)))).toBe('ab');
});

it('adds the older page once, and only after the entry it was asked for', () => {
  const before: Listed = { ...page('a,b,c', 'c'), top: 3 };
  const after = withOlder(before, 'c', page('c,d,e', null));
  expect(ids(after)).toBe('abcde');
  expect(after).toMatchObject({ next: null, top: 3 });
  expect(withOlder(after, 'c', page('c,d,e', null))).toBe(after);
});
