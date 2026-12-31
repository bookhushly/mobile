import type { Activity } from '@/features/customer/schemas/balance';

import { asOf, entryWords, pictureFor, rowWords, stepTime } from '../entryWords';

const NOW = Date.parse('2026-12-26T13:20:00Z'); // 2:20 pm in Lagos
const entry = (over: Partial<Activity> = {}): Activity => ({
  id: 'e1',
  kind: 'refund',
  title: 'The Lagoon House Ikoyi',
  detail: 'Refund',
  photo_url: null,
  poster: false,
  amount: 52500,
  status: 'done',
  created_at: '2026-12-26T13:15:00Z',
  reference: 'BH-7F3A-29CD',
  ...over,
});
const withdrawal = (over: Partial<Activity> = {}) =>
  entry({
    kind: 'withdrawal',
    title: 'GTBank ••••4821',
    detail: 'Withdrawal',
    amount: -52500,
    ...over,
  });
const added = (over: Partial<Activity> = {}) =>
  entry({
    kind: 'added',
    title: 'Money added',
    detail: 'By card ••••4081',
    amount: 20000,
    ...over,
  });

it('rows say what happened, then the Lagos day', () => {
  const line = (e: Activity) => rowWords(e, NOW).line;
  expect(line(entry())).toBe('Refund · Today');
  expect(line(entry({ created_at: '2026-12-25T23:30:00Z' }))).toBe('Refund · Today');
  expect(line(entry({ created_at: '2026-12-25T10:00:00Z' }))).toBe('Refund · Yesterday');
  expect(line(entry({ created_at: '2026-12-02T23:30:00Z' }))).toBe('Refund · 3 Dec');
  expect(line(entry({ created_at: '2025-12-02T10:00:00Z' }))).toBe('Refund · 2 Dec 2025');
  expect(line(entry({ title: 'Refund', detail: null }))).toBe('Today');
  expect(line(entry({ created_at: 'nonsense' }))).toBe('Refund');
  expect(line(withdrawal())).toBe('Sent · Today');
  expect(line(withdrawal({ status: 'sent_back' }))).toBe('Sent back · Today');
  expect(line(added())).toBe('By card ••••4081 · Today');
  expect(line(added({ status: 'on_its_way' }))).toBe('Confirming · Today');
});

it('amounts carry a sign only when the money is theirs or gone', () => {
  const words = (e: Activity) => {
    const { amount, tone, status } = entryWords(e);
    return [amount, tone, status];
  };
  expect(words(entry())).toEqual(['+₦52,500', 'in', 'Done']);
  expect(words(entry({ amount: 1234.5 }))).toEqual(['+₦1,234.50', 'in', 'Done']);
  expect(words(withdrawal())).toEqual(['−₦52,500', 'out', 'Sent']);
  expect(words(withdrawal({ status: 'sent_back' }))).toEqual(['₦52,500', 'back', 'Sent back']);
  expect(words(added({ status: 'on_hold' }))).toEqual(['₦20,000', 'waiting', 'On hold']);
  expect(words(added({ status: 'on_its_way' }))).toEqual(['₦20,000', 'waiting', 'Confirming']);
});

it('still shows a row whose kind or status is newer than the app', () => {
  expect(rowWords(entry({ kind: 'gift', status: 'sparkling' }), NOW)).toMatchObject({
    title: 'The Lagoon House Ikoyi',
    line: 'Refund · Today',
    amount: '+₦52,500',
    status: null,
  });
  // An object's own members are not statuses.
  expect(entryWords(withdrawal({ status: 'constructor' })).status).toBeNull();
});

it('every row has a picture: the photo, the card, the bank’s letters, or money', () => {
  const photo = 'https://res.cloudinary.com/x/lagoon.jpg';
  expect(pictureFor(entry({ photo_url: photo }))).toEqual({ photo });
  for (const bad of ['https://', 'http://x.test/a.jpg', 'javascript:alert(1)', 'file:///etc/hosts'])
    expect(pictureFor(entry({ photo_url: bad }))).toEqual({ letters: '₦' });
  expect(pictureFor(added())).toEqual({ card: '4081' });
  expect(pictureFor(added({ detail: 'By card' }))).toEqual({ card: '' });
  expect(pictureFor(added({ detail: 'By bank transfer' }))).toEqual({ letters: '₦' });
  expect(pictureFor(withdrawal({ title: 'Your card ••••4081' }))).toEqual({ card: '4081' });
  const letters = (title: string) => pictureFor(withdrawal({ title }));
  expect(letters('GTBank ••••4821 and your card ••••4081')).toEqual({ letters: 'GT' });
  expect(letters('First Bank of Nigeria ••••4821')).toEqual({ letters: 'FB' });
  expect(letters('(OPay) ••••4821')).toEqual({ letters: 'OP' });
  expect(letters('The account it came from')).toEqual({ letters: '₦' });
});

it('times are Lagos times', () => {
  expect(asOf(NOW - 10 * 60_000, NOW)).toBe('2:10 pm today');
  expect(asOf(Date.parse('2026-12-24T10:00:00Z'), NOW)).toBe('11:00 am on 24 December');
  expect(stepTime('2026-12-26T13:14:00Z', NOW)).toBe('Today, 2:14 pm');
  expect(stepTime(null, NOW)).toBeNull();
});
