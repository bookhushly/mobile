import { refundNote } from '@/features/customer/domain/refundPolicy';

const NOW = Date.parse('2026-12-25T11:00:00Z');
const UNTIL = '2027-01-22T13:00:00.000Z';
const q = (p: object) => ({ paid: 1000, refund: 1000, policy: null, fullRefundUntil: null, ...p });

it('before the deadline: the day and Lagos time, then what happens after', () => {
  expect(
    refundNote(q({ policy: 'first_night_24h', fullRefundUntil: UNTIL }), 'hotel', NOW),
  ).toEqual({
    title: 'Full refund until Fri 22 Jan, 2:00 pm',
    after: 'After that, one night is charged',
  });
  expect(refundNote(q({ policy: 'flexible', fullRefundUntil: UNTIL }), 'event', NOW)?.after).toBe(
    'After that, 50% back',
  );
  expect(refundNote(q({ policy: 'strict', fullRefundUntil: UNTIL }), 'hotel', NOW)?.after).toBe(
    'After that, 50% back, and nothing in the last 48 hours',
  );
  // A policy this version doesn't know: the server's deadline is still true.
  expect(refundNote(q({ policy: 'new_one', fullRefundUntil: UNTIL }), 'hotel', NOW)).toEqual({
    title: 'Full refund until Fri 22 Jan, 2:00 pm',
    after: null,
  });
});

it('no policy: a full refund until the day', () => {
  expect(refundNote(q({}), 'hotel', NOW)?.title).toBe('Full refund if you cancel before check-in');
  expect(refundNote(q({}), 'event', NOW)?.title).toBe(
    'Full refund if you cancel before the day of the event',
  );
});

it('past the deadline: what comes back now', () => {
  const past = '2026-12-24T13:00:00.000Z';
  expect(
    refundNote(q({ policy: 'strict', fullRefundUntil: past, refund: 500 }), 'hotel', NOW),
  ).toEqual({ title: 'You’d get ₦500 back if you cancel now', after: null });
  expect(refundNote(q({ policy: 'non_refundable', refund: 0 }), 'hotel', NOW)).toEqual({
    title: 'No refund if you cancel',
    after: null,
  });
});

it('a server that sends no deadline: the policy in words, or nothing', () => {
  const old = { paid: 1000, refund: 1000, policy: 'flexible' };
  expect(refundNote(old, 'hotel', NOW)).toEqual({
    title: 'Full refund if you cancel at least 24 hours before check-in',
    after: 'After that, 50% back',
  });
  expect(refundNote({ ...old, policy: 'new_one' }, 'hotel', NOW)).toBeNull();
});

it('nothing paid: nothing to say', () => {
  expect(refundNote(q({ paid: 0, refund: 0 }), 'hotel', NOW)).toBeNull();
});
