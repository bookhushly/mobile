import { countdown, journey, whenLine } from '@/features/customer/domain/journey';
import type { MyBooking } from '@/features/customer/domain/myBookings';

function booking(p: Partial<MyBooking> = {}): MyBooking {
  return {
    kind: 'hotel',
    id: 'b1',
    title: 'The Lagoon House',
    place: 'Ikoyi, Lagos',
    start: '2027-01-22',
    end: '2027-01-29',
    time: '14:00',
    status: 'Confirmed',
    tone: 'success',
    paid: true,
    pending: false,
    when: 'upcoming',
    next: '',
    imageUrl: 'https://img/lagoon.jpg',
    createdAt: '2026-12-01T10:00:00Z',
    ...p,
  };
}

const lists = (p: { today?: MyBooking[]; upcoming?: MyBooking[]; past?: MyBooking[] }) => ({
  today: p.today ?? [],
  upcoming: p.upcoming ?? [],
  past: p.past ?? [],
});

describe('journey', () => {
  it('is null with nothing booked', () => {
    expect(journey(lists({}))).toBeNull();
  });

  it('counts trips done and coming up, never cancelled, refunded, no-show or unpaid ones', () => {
    const j = journey(
      lists({
        upcoming: [
          booking({ id: 'u1' }),
          booking({ id: 'u2', status: 'Pending payment', paid: false }),
        ],
        past: [
          booking({ id: 'p1', when: 'past', status: 'Completed', start: '2026-12-14' }),
          booking({ id: 'p2', when: 'past', status: 'Cancelled', start: '2026-12-01' }),
          booking({ id: 'p3', when: 'past', status: 'Refunded', start: '2026-11-20' }),
          booking({ id: 'p4', when: 'past', status: 'No-show', start: '2026-11-10' }),
          booking({ id: 'p5', when: 'past', status: 'Checked out', start: '2026-11-03' }),
        ],
      }),
    );
    expect(j?.count).toBe(3);
    expect(j?.stamps.map((s) => s.booking.id)).toEqual(['p5', 'p1', 'u1']);
  });

  it('dates done stamps by month and the next one by day, and marks it next', () => {
    const j = journey(
      lists({
        upcoming: [booking({ id: 'u1', start: '2027-01-22' })],
        past: [booking({ id: 'p1', when: 'past', status: 'Completed', start: '2026-11-03' })],
      }),
    );
    expect(j?.stamps).toEqual([
      expect.objectContaining({ date: 'Nov 2026', next: false }),
      expect.objectContaining({ date: '22 Jan', next: true }),
    ]);
  });

  it('calls a booking happening today "Today"', () => {
    const j = journey(lists({ today: [booking({ id: 't1', when: 'today' })] }));
    expect(j?.stamps[0]).toEqual(expect.objectContaining({ date: 'Today', next: true }));
    expect(j?.next?.id).toBe('t1');
  });

  it('keeps the three newest stamps, the next one last', () => {
    const past = ['2026-12-20', '2026-12-10', '2026-11-30', '2026-11-01'].map((start, i) =>
      booking({ id: `p${String(i)}`, when: 'past', status: 'Completed', start }),
    );
    const j = journey(lists({ upcoming: [booking({ id: 'u1' })], past }));
    expect(j?.stamps.map((s) => s.booking.id)).toEqual(['p1', 'p0', 'u1']);
    expect(j?.count).toBe(5);
  });

  it('says since when from the oldest counted booking, in Lagos time', () => {
    const j = journey(
      lists({
        upcoming: [booking({ id: 'u1', createdAt: '2026-12-01T10:00:00Z' })],
        past: [
          booking({
            id: 'p1',
            when: 'past',
            status: 'Completed',
            start: '2026-11-03',
            createdAt: '2026-09-30T23:30:00Z',
          }),
        ],
      }),
    );
    expect(j?.since).toBe('October 2026');
  });

  it('has no since when no counted booking carries a date', () => {
    expect(journey(lists({ upcoming: [booking({ createdAt: null })] }))?.since).toBeNull();
  });

  it('labels a stamp by its title, else its place', () => {
    const j = journey(lists({ upcoming: [booking({ title: null, place: 'Lekki, Lagos' })] }));
    expect(j?.stamps[0]?.label).toBe('Lekki, Lagos');
  });

  it('takes the cover from the next trip, else the newest done one with a photo', () => {
    const done = booking({
      id: 'p1',
      when: 'past',
      status: 'Completed',
      imageUrl: 'https://img/p1.jpg',
    });
    expect(journey(lists({ upcoming: [booking({ imageUrl: null })], past: [done] }))?.cover).toBe(
      'https://img/p1.jpg',
    );
    expect(journey(lists({ upcoming: [booking({ imageUrl: null })] }))?.cover).toBeNull();
  });
});

it('a stamp with no name or place is labelled by its kind, never blank', () => {
  const j = journey(lists({ upcoming: [booking({ title: null, place: null, kind: 'event' })] }));
  expect(j?.stamps[0]?.label).toBe('Event');
});

describe('countdown', () => {
  it('says how soon, or the status once it is past', () => {
    expect(countdown(booking({ start: '2027-01-22' }), '2026-12-25')).toBe('In 28 days');
    expect(countdown(booking({ start: '2026-12-26' }), '2026-12-25')).toBe('Tomorrow');
    expect(countdown(booking({ when: 'today', start: '2026-12-20' }), '2026-12-25')).toBe('Today');
    expect(countdown(booking({ when: 'past', status: 'Cancelled' }), '2026-12-25')).toBe(
      'Cancelled',
    );
  });
});

describe('whenLine', () => {
  it('a stay: its dates and nights', () => {
    expect(whenLine(booking({ start: '2027-01-22', end: '2027-01-29' }))).toBe(
      '22–29 Jan · 7 nights',
    );
    expect(whenLine(booking({ start: '2027-01-22', end: '2027-01-23' }))).toBe(
      '22–23 Jan · 1 night',
    );
  });
  it('an event: its day, time and place, leaving out what is unknown', () => {
    const e = booking({ kind: 'event', start: '2026-12-14', end: '2026-12-14', time: '19:00' });
    expect(whenLine(e)).toBe('Mon 14 Dec · 7:00 pm · Ikoyi, Lagos');
    expect(whenLine({ ...e, time: null, place: null })).toBe('Mon 14 Dec');
  });
});
