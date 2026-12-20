import { blockedNights, bookedNights, planToggle } from '@/features/vendor/domain/calendarBlocks';

describe('blockedNights', () => {
  it('counts both the first and last day of a block, inside the month only', () => {
    const blocks = [
      { id: 'a', start: '2026-11-29', end: '2026-12-02' },
      { id: 'b', start: '2026-12-10', end: '2026-12-10' },
      { id: 'c', start: '2026-12-31', end: '2027-01-04' },
    ];
    expect(blockedNights(blocks, '2026-12-01')).toEqual([
      '2026-12-01',
      '2026-12-02',
      '2026-12-10',
      '2026-12-31',
    ]);
  });
  it('lists a night once when two blocks overlap', () => {
    const blocks = [
      { id: 'a', start: '2026-12-01', end: '2026-12-03' },
      { id: 'b', start: '2026-12-03', end: '2026-12-04' },
    ];
    expect(blockedNights(blocks, '2026-12-01')).toEqual([
      '2026-12-01',
      '2026-12-02',
      '2026-12-03',
      '2026-12-04',
    ]);
  });
});

describe('bookedNights', () => {
  it('is every night from check-in up to (not including) check-out', () => {
    const stays = [
      { checkIn: '2026-12-05', checkOut: '2026-12-08' },
      { checkIn: '2026-11-30', checkOut: '2026-12-02' },
    ];
    expect(bookedNights(stays, '2026-12-01')).toEqual([
      '2026-12-01',
      '2026-12-05',
      '2026-12-06',
      '2026-12-07',
    ]);
  });
});

describe('planToggle', () => {
  it('blocks a free night as a one-day block', () => {
    expect(planToggle([], '2026-12-14')).toEqual({
      kind: 'block',
      start: '2026-12-14',
      end: '2026-12-14',
    });
  });
  it('opens a blocked night with one unblock of that night, whatever block holds it', () => {
    expect(planToggle([{ id: 'a', start: '2026-12-14', end: '2026-12-14' }], '2026-12-14')).toEqual(
      { kind: 'unblock', date: '2026-12-14' },
    );
    expect(planToggle([{ id: 'a', start: '2026-12-10', end: '2026-12-15' }], '2026-12-12')).toEqual(
      { kind: 'unblock', date: '2026-12-12' },
    );
  });
  it('a night next to a block is still free', () => {
    expect(planToggle([{ id: 'a', start: '2026-12-10', end: '2026-12-12' }], '2026-12-13')).toEqual(
      { kind: 'block', start: '2026-12-13', end: '2026-12-13' },
    );
  });
});
