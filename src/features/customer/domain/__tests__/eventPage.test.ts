import {
  eventCalendar,
  eventOver,
  eventRefund,
  eventSoon,
  fitWhole,
  introParts,
  isOnlinePlace,
  venueParts,
} from '@/features/customer/domain/eventPage';

const NYE = {
  event_date: '2026-12-31T00:00:00',
  event_end_date: null,
  event_time: '2026-12-31T18:00:00+00:00', // 7:00 pm in Lagos
};
const at = (iso: string) => Date.parse(iso);
const NOW = at('2026-12-26T12:00:00+01:00');

describe('eventSoon', () => {
  it.each([
    ['2026-12-26T12:00:00+01:00', 'In 5 days, Ada'],
    ['2026-12-30T23:59:00+01:00', 'Tomorrow, Ada'],
    ['2026-12-31T00:30:00+01:00', 'Today, Ada'],
  ])('at %s says %s', (now, said) => {
    expect(eventSoon(NYE, at(now), 'Ada')).toBe(said);
  });
  it('has no name for a guest, and nothing to say once it is over', () => {
    expect(eventSoon(NYE, NOW, null)).toBe('In 5 days');
    expect(eventSoon(NYE, at('2027-01-01T09:00:00+01:00'), 'Ada')).toBeNull();
    expect(eventSoon({ ...NYE, event_date: 'soon' }, NOW, 'Ada')).toBeNull();
  });
  it('stops counting down once it has started', () => {
    expect(eventSoon(NYE, at('2026-12-31T18:59:00+01:00'), 'Ada')).toBe('Today, Ada');
    expect(eventSoon(NYE, at('2026-12-31T19:00:00+01:00'), 'Ada')).toBeNull();
    expect(eventSoon({ ...NYE, event_time: null }, at('2026-12-31T20:00:00+01:00'), null)).toBe(
      'Today',
    );
  });
  it('is on now between its first and last day', () => {
    const run = { ...NYE, event_end_date: '2027-01-02T00:00:00' };
    expect(eventSoon(run, at('2027-01-01T09:00:00+01:00'), null)).toBe('On now');
  });
});

it('is over only after its last day', () => {
  expect(eventOver(NYE, at('2026-12-31T23:59:00+01:00'))).toBe(false);
  expect(eventOver(NYE, at('2027-01-01T00:00:00+01:00'))).toBe(true);
  expect(eventOver({ ...NYE, event_date: null }, NOW)).toBe(false);
});

describe('eventCalendar', () => {
  it('has the tile, the day in full and the start', () => {
    expect(eventCalendar(NYE, NOW)).toEqual({
      month: 'Dec',
      day: '31',
      title: 'Thursday 31 December',
      sub: 'Starts at 7:00 pm',
    });
    expect(eventCalendar({ ...NYE, event_time: '19:00' }, NOW)?.sub).toBe('Starts at 7:00 pm');
    expect(eventCalendar({ ...NYE, event_time: null }, NOW)?.sub).toBeNull();
    expect(eventCalendar({ ...NYE, event_date: 'soon' }, NOW)).toBeNull();
  });
  it('gives both days of a longer event', () => {
    expect(eventCalendar({ ...NYE, event_end_date: '2027-01-02T00:00:00' }, NOW)?.title).toBe(
      'Thu 31 Dec to Sat 2 Jan',
    );
  });
  it('says it started once it has', () => {
    expect(eventCalendar(NYE, at('2026-12-31T19:00:00+01:00'))?.sub).toBe('Started at 7:00 pm');
  });
});

describe('introParts', () => {
  it('sets the first sentence apart from the rest', () => {
    expect(
      introParts('An evening of live jazz with a band. Seated tables, food and drinks.'),
    ).toEqual({
      lead: 'An evening of live jazz with a band.',
      rest: 'Seated tables, food and drinks.',
    });
    expect(introParts('A night of live music in Lagos\nDoors at six.')).toEqual({
      lead: 'A night of live music in Lagos',
      rest: 'Doors at six.',
    });
    expect(introParts('Dance until the new year!')).toEqual({
      lead: 'Dance until the new year!',
      rest: null,
    });
  });
  it('never stops at a short form or an initial', () => {
    expect(introParts('An evening of live music with Dr. Sid and J. Cole. Come early.').lead).toBe(
      'An evening of live music with Dr. Sid and J. Cole.',
    );
    expect(introParts('Gates open for everyone at 7 p.m. Lagos time. Come early.').lead).toBe(
      'Gates open for everyone at 7 p.m. Lagos time.',
    );
  });
  it('leaves a very long opening as ordinary text', () => {
    const long = `${'word '.repeat(40)}end. Then more.`;
    expect(introParts(long)).toEqual({ lead: null, rest: long });
  });
  it('reads only the opening, so an enormous description costs nothing', () => {
    const match = jest.spyOn(String.prototype, 'matchAll');
    for (const long of [`${'!'.repeat(20_000)}x`, 'a. '.repeat(7_000), `${' '.repeat(20_000)}!x`]) {
      match.mockClear();
      introParts(long);
      expect(match.mock.contexts.every((c) => String(c).length < 130)).toBe(true);
    }
    match.mockRestore();
    const more = 'word '.repeat(4_000).trim();
    expect(introParts(`\n\nCome and dance! ${more}`)).toEqual({ lead: 'Come and dance!', rest: more });
    const exact = `${'x'.repeat(119)}.`;
    expect(introParts(`${exact} More.`)).toEqual({ lead: exact, rest: 'More.' });
    expect(introParts(`x${exact} More.`).lead).toBeNull();
  });
});

it('splits a venue into the place and its area', () => {
  expect(venueParts('Terra Kulture, Victoria Island, Lagos')).toEqual({
    name: 'Terra Kulture',
    area: 'Victoria Island, Lagos',
  });
  expect(venueParts('12, Adeola Odeku Street, Lagos')).toEqual({
    name: '12 Adeola Odeku Street',
    area: 'Lagos',
  });
  expect(venueParts('Eko Hotel')).toEqual({ name: 'Eko Hotel', area: null });
  expect(venueParts(' , ')).toBeNull();
  expect(isOnlinePlace('Online (Zoom)')).toBe(true);
  expect(isOnlinePlace('Onikan Stadium')).toBe(false);
});

describe('eventRefund', () => {
  it('gives the deadline in Lagos time, to the minute the server uses', () => {
    const note = {
      title: 'Full refund until Wed 30 Dec, 7:00 pm',
      after: 'After that, 50% back until the day of the event',
    };
    expect(eventRefund('flexible', NYE, NOW)).toEqual(note);
    expect(eventRefund('flexible', NYE, at('2026-12-30T19:00:00+01:00'))).toEqual(note);
    expect(eventRefund('flexible', NYE, at('2026-12-30T19:00:01+01:00'))?.title).toBe(
      '50% back if you cancel',
    );
  });
  it('never offers a full refund whose deadline has gone', () => {
    expect(eventRefund('moderate', NYE, at('2026-12-26T19:00:01+01:00'))?.title).toBe(
      '50% back if you cancel',
    );
    expect(eventRefund('strict', NYE, NOW)).toEqual({
      title: '50% back if you cancel',
      after: 'Nothing in the last 48 hours',
    });
    expect(eventRefund('strict', NYE, at('2026-12-29T19:00:01+01:00'))?.title).toBe(
      'No refund if you cancel now',
    );
  });
  it('says what the default and no-refund events do', () => {
    expect(eventRefund(null, NYE, NOW)?.title).toBe('Full refund until the day of the event');
    expect(eventRefund('non_refundable', NYE, NOW)?.title).toBe('No refunds');
  });
  it.each(['flexible', 'moderate', 'strict', 'non_refundable', null])(
    'promises no refund on the day itself (%s): the server refuses the cancel',
    (policy) => {
      const day = { title: 'Can’t be cancelled on the day', after: null };
      expect(eventRefund(policy, NYE, at('2026-12-31T00:00:00+01:00'))).toEqual(day);
      expect(eventRefund(policy, NYE, at('2026-12-31T12:00:00+01:00'))).toEqual(day);
    },
  );
  it('still gives half back late on the day before', () => {
    expect(eventRefund('flexible', NYE, at('2026-12-30T23:59:00+01:00'))).toEqual({
      title: '50% back if you cancel',
      after: 'Until the day of the event',
    });
  });
  it('promises nothing it can’t check', () => {
    expect(eventRefund(undefined, NYE, NOW)).toBeNull();
    expect(eventRefund('a_new_policy', NYE, NOW)).toBeNull();
    expect(eventRefund('flexible', NYE, at('2026-12-31T19:00:00+01:00'))).toBeNull();
    // No readable date: the rule in words, without a deadline.
    expect(eventRefund('flexible', { ...NYE, event_date: null }, NOW)?.title).toContain('24 hours');
  });
});

it('shows a photo whole, whatever its shape', () => {
  const box = { width: 408, height: 410 };
  expect(fitWhole(4 / 5, box)).toEqual({ width: 328, height: 410 });
  expect(fitWhole(1, box)).toEqual({ width: 408, height: 408 });
  expect(fitWhole(2, box)).toEqual({ width: 408, height: 204 });
});
