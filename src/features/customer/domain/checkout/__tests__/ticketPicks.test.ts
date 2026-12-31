import {
  fanOf,
  isVip,
  quickCounts,
  ticketCap,
  typedCount,
} from '@/features/customer/domain/checkout/ticketPicks';

describe('ticketCap', () => {
  const open = { remaining: null, maxPerOrder: null, chosen: 0, total: 0 };
  it('is the booking’s 20 when nothing else holds it back', () => {
    expect(ticketCap(open)).toBe(20);
  });
  it('is what is left, or the organiser’s own limit, when lower', () => {
    expect(ticketCap({ ...open, remaining: 4 })).toBe(4);
    expect(ticketCap({ ...open, remaining: 9, maxPerOrder: 6 })).toBe(6);
  });
  it('leaves room for the other types already chosen', () => {
    expect(ticketCap({ ...open, chosen: 3, total: 15 })).toBe(8);
  });
  it('never drops below what is chosen, or below nothing', () => {
    expect(ticketCap({ ...open, remaining: 1, chosen: 3, total: 3 })).toBe(3);
    expect(ticketCap({ ...open, remaining: -2 })).toBe(0);
  });
});

describe('typedCount', () => {
  it('reads digits only and stops at the most allowed', () => {
    expect(typedCount('12', 20)).toBe(12);
    expect(typedCount(' 1a2 ', 20)).toBe(12);
    expect(typedCount('250', 20)).toBe(20);
    expect(typedCount('', 20)).toBe(0);
    expect(typedCount('-', 20)).toBe(0);
  });
});

it('quickCounts offers only counts they can have', () => {
  expect(quickCounts(20)).toEqual([2, 5, 10, 15, 20]);
  expect(quickCounts(7)).toEqual([2, 5]);
  expect(quickCounts(1)).toEqual([]);
});

it('isVip reads the organiser’s own name for the ticket', () => {
  expect(isVip('VIP table for two')).toBe(true);
  expect(isVip('Vvip')).toBe(true);
  expect(isVip('Regular')).toBe(false);
  expect(isVip('Viper lounge')).toBe(false);
});

describe('fanOf', () => {
  it('is empty with nothing chosen', () => {
    expect(fanOf(0, 0)).toEqual([]);
  });
  it('tilts one ticket a little and spreads several evenly', () => {
    expect(fanOf(1, 0)).toEqual([{ shift: 0, tilt: -3, vip: false }]);
    expect(fanOf(2, 0).map((c) => [c.shift, c.tilt])).toEqual([
      [-28, -4.5],
      [28, 4.5],
    ]);
  });
  it('shows at most five, closer together', () => {
    const fan = fanOf(20, 0);
    expect(fan.map((c) => c.shift)).toEqual([-80, -40, 0, 40, 80]);
  });
  it('puts VIP tickets last and keeps one ordinary ticket in view', () => {
    expect(fanOf(3, 1).map((c) => c.vip)).toEqual([false, false, true]);
    expect(fanOf(20, 15).map((c) => c.vip)).toEqual([false, true, true, true, true]);
    expect(fanOf(2, 2).map((c) => c.vip)).toEqual([true, true]);
  });
});
