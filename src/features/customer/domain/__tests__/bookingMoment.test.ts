import {
  bookingMoment,
  firstNameOf,
  guestsInWords,
  statusLine,
} from '@/features/customer/domain/bookingMoment';
import { type MoneyBack } from '@/features/customer/domain/moneyBack';
import { fromApartment, fromEvent, fromHotel } from '@/features/customer/domain/myBookings';

import { ap, ev, ho, TODAY } from '../../hooks/__tests__/customerTestUtils';

const NAME = 'Ada';
// A 7-night stay, 29 days after TODAY (2026-10-13).
const WEEK = { check_in_date: '2026-11-11', check_out_date: '2026-11-18' };
const hotel = (p: Parameters<typeof ho>[0], today = TODAY) => fromHotel(ho(p), today);
const say = (p: Parameters<typeof ho>[0], today: string, firstName: string | null = NAME) =>
  bookingMoment(hotel(p, today), { today, firstName, checkOutTime: '12:00:00' });

describe('a stay, by stage', () => {
  it('before: whose stay it is, how long and where', () => {
    expect(say(WEEK, TODAY)).toEqual({
      stage: 'before',
      heading: 'Ada, you’re spending 7 nights at Harbour Suites',
      sub: 'You’re all set. Nothing to do until check-in.',
    });
    expect(say({ ...WEEK, check_out_date: '2026-11-12' }, TODAY).heading).toBe(
      'Ada, you’re spending 1 night at Harbour Suites',
    );
    expect(say(WEEK, TODAY, null).heading).toBe('You’re spending 7 nights at Harbour Suites');
  });

  it('a hidden hotel is never named', () => {
    expect(say({ ...WEEK, hotel: null }, TODAY).heading).toBe('Ada, you’re spending 7 nights away');
  });

  it('the day before, and the day', () => {
    expect(say(WEEK, '2026-11-10')).toEqual({
      stage: 'tomorrow',
      heading: 'See you tomorrow, Ada',
      sub: '7 nights. Check-in is from 2:00 pm.',
    });
    expect(say(WEEK, '2026-11-11')).toEqual({
      stage: 'today',
      heading: 'Today’s the day, Ada',
      sub: '7 nights. Check-in is from 2:00 pm.',
    });
    // An apartment has no code to show.
    const b = fromApartment(
      ap({ booking_status: 'confirmed', check_in_date: TODAY, check_out_date: '2026-10-15' }),
      TODAY,
    );
    expect(bookingMoment(b, { today: TODAY, firstName: null })).toEqual({
      stage: 'today',
      heading: 'Today’s the day',
      sub: '2 nights.',
    });
  });

  it('checked in: which night it is, then the last morning', () => {
    const inHouse = { ...WEEK, booking_status: 'checked_in' as const };
    expect(say(inHouse, '2026-11-13')).toEqual({
      stage: 'during',
      heading: 'Night 3 of 7',
      sub: 'Check-out is Wed 18 Nov, by 12:00 pm.',
    });
    expect(say(inHouse, '2026-11-11').heading).toBe('Night 1 of 7');
    expect(say(inHouse, '2026-11-18')).toEqual({
      stage: 'during',
      heading: 'Check-out is today, Ada',
      sub: 'By 12:00 pm.',
    });
  });

  it('started but never marked as checked in: no night is claimed', () => {
    expect(say(WEEK, '2026-11-13')).toEqual({
      stage: 'during',
      heading: 'Your stay started on Wed 11 Nov',
      sub: 'Check-out is Wed 18 Nov, by 12:00 pm.',
    });
  });

  it('after: asks how it was', () => {
    const out = { ...WEEK, booking_status: 'checked_out' as const };
    expect(say(out, '2026-11-20').heading).toBe('How was your week, Ada?');
    expect(say({ ...out, check_out_date: '2026-11-13' }, '2026-11-20').heading).toBe(
      'How was your stay, Ada?',
    );
    expect(say(out, '2026-11-20').stage).toBe('after');
  });
});

describe('an event, by stage', () => {
  const at = (today: string, p: Parameters<typeof ev>[0] = {}) =>
    bookingMoment(fromEvent(ev(p), today), { today, firstName: NAME });
  it('before, tomorrow, today, after', () => {
    expect(at(TODAY)).toEqual({
      stage: 'before',
      heading: 'Ada, you’re going to Afrobeats night',
      sub: 'You’re all set. Nothing to do until the day.',
    });
    expect(at('2026-10-19')).toMatchObject({
      heading: 'See you tomorrow, Ada',
      sub: 'It starts at 7:00 pm.',
    });
    expect(at('2026-10-20')).toMatchObject({
      heading: 'Today’s the day, Ada',
      sub: 'It starts at 7:00 pm.',
    });
    expect(at('2026-10-21').heading).toBe('How was it, Ada?');
  });
  it('paid but not confirmed yet', () => {
    expect(at(TODAY, { status: 'pending' })).toMatchObject({
      stage: 'unsettled',
      sub: 'Your payment is in. We’re confirming your booking.',
    });
  });
});

describe('bookings that aren’t going ahead, or not yet', () => {
  it('says so, and never "you’re all set"', () => {
    expect(say({ ...WEEK, payment_status: 'pending' }, TODAY)).toEqual({
      stage: 'unsettled',
      heading: 'Ada, you chose 7 nights at Harbour Suites',
      sub: null,
    });
    expect(say({ ...WEEK, payment_status: 'pending' }, '2026-12-01')).toMatchObject({
      stage: 'over',
      heading: 'This booking wasn’t paid for',
    });
    expect(say({ ...WEEK, booking_status: 'cancelled' }, TODAY)).toMatchObject({
      stage: 'over',
      heading: 'This booking was cancelled',
    });
    expect(say({ ...WEEK, payment_status: 'refunded' }, TODAY).heading).toBe(
      'This booking was refunded',
    );
    const missed = fromApartment(ap({ booking_status: 'no_show' }), TODAY);
    expect(bookingMoment(missed, { today: TODAY, firstName: NAME })).toMatchObject({
      stage: 'over',
      heading: 'This stay was marked as a no-show',
    });
  });
});

describe('statusLine', () => {
  const line = (p: Parameters<typeof ho>[0], today: string, back?: MoneyBack) =>
    statusLine(hotel(p, today), today, back);
  it.each([
    [{}, TODAY, { word: 'Confirmed', detail: 'in 29 days', mark: 'done' }],
    [{}, '2026-11-10', { word: 'Confirmed', detail: 'tomorrow', mark: 'done' }],
    [{}, '2026-11-11', { word: 'Confirmed', detail: 'today', mark: 'done' }],
    [{}, '2026-11-13', { word: 'Confirmed', detail: 'until 18 Nov', mark: 'done' }],
    [{}, '2026-11-20', { word: 'Ended', detail: '18 Nov', mark: 'past' }],
    [
      { booking_status: 'checked_in' as const },
      '2026-11-16',
      { word: 'Checked in', detail: '2 nights left', mark: 'inside' },
    ],
    [
      { booking_status: 'checked_in' as const },
      '2026-11-17',
      { word: 'Checked in', detail: '1 night left', mark: 'inside' },
    ],
    [
      { booking_status: 'checked_in' as const },
      '2026-11-18',
      { word: 'Checked in', detail: 'check-out today', mark: 'inside' },
    ],
    // The desk never checked them out.
    [
      { booking_status: 'checked_in' as const },
      '2026-11-21',
      { word: 'Ended', detail: '18 Nov', mark: 'past' },
    ],
    [
      { booking_status: 'checked_out' as const },
      '2026-11-20',
      { word: 'Checked out', detail: '18 Nov', mark: 'past' },
    ],
    [
      { payment_status: 'pending' as const },
      TODAY,
      { word: 'Not confirmed yet', detail: null, mark: 'waiting' },
    ],
    [
      { booking_status: 'cancelled' as const },
      TODAY,
      { word: 'Cancelled', detail: null, mark: 'cancelled' },
    ],
  ])('%j on %s', (p, today, want) => {
    expect(line({ ...WEEK, ...p }, today)).toEqual(want);
  });
  it('a cancelled booking whose money went back says so', () => {
    expect(line({ ...WEEK, booking_status: 'cancelled' }, TODAY, 'full').detail).toBe('refunded');
    expect(line({ ...WEEK, booking_status: 'cancelled' }, TODAY, 'part').detail).toBe(
      'partly refunded',
    );
    expect(line({ ...WEEK, payment_status: 'refunded' }, TODAY, 'part')).toEqual({
      word: 'Partly refunded',
      detail: null,
      mark: 'refunded',
    });
  });
});

it('firstNameOf: the first word, or nothing', () => {
  expect(firstNameOf('  Ada Obi ')).toBe('Ada');
  expect(firstNameOf('')).toBeNull();
  expect(firstNameOf(null)).toBeNull();
  // An email saved as a name isn't one to greet with.
  expect(firstNameOf('ada@example.com')).toBeNull();
});

it('guestsInWords: words up to twelve, then figures', () => {
  expect(guestsInWords(1)).toBe('One guest');
  expect(guestsInWords(6)).toBe('Six guests');
  expect(guestsInWords(13)).toBe('13 guests');
  expect(guestsInWords(0)).toBeNull();
  expect(guestsInWords(null)).toBeNull();
});

it('the code is mentioned only when there is one to show', () => {
  const facts = { today: '2026-11-11', firstName: null };
  const b = hotel(WEEK, '2026-11-11');
  expect(bookingMoment(b, { ...facts, hasCode: true }).sub).toBe(
    '7 nights. Check-in is from 2:00 pm. Show your code at the front desk.',
  );
  expect(bookingMoment(b, facts).sub).not.toMatch(/code/);
});

it('an event that has started doesn’t say it starts', () => {
  const b = fromEvent(ev({}), '2026-10-20');
  const at = (iso: string) =>
    bookingMoment(b, { today: '2026-10-20', firstName: null, nowMs: Date.parse(iso) }).sub;
  expect(at('2026-10-20T17:59:00Z')).toBe('It starts at 7:00 pm.');
  expect(at('2026-10-20T18:00:00Z')).toBe('It started at 7:00 pm.');
});

it('cancelled after paying: says there is no refund on record, and claims nothing else', () => {
  const b = hotel({ ...WEEK, booking_status: 'cancelled' });
  const facts = { today: TODAY, firstName: null };
  expect(bookingMoment(b, { ...facts, back: 'none' }).sub).toBe(
    'We have no refund on record for it.',
  );
  // The status can say refunded before the money moved.
  expect(bookingMoment(b, { ...facts, back: 'unconfirmed' }).sub).toBe(
    'If the money hasn’t reached you, chat with Nora.',
  );
  expect(statusLine(b, TODAY, 'unconfirmed').detail).toBe('refund not confirmed');
  expect(bookingMoment(b, facts).sub).toBeNull();
});
