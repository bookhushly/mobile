import {
  dayAt,
  eventWhen,
  guestsCount,
  guestsLine,
  joinAddress,
  mapsUrl,
  nightsLabel,
  packagesLine,
  paymentLine,
  paymentWord,
  directionsTo,
} from '@/features/customer/domain/detailText';
import { moneyBack } from '@/features/customer/domain/moneyBack';

it('lists ticket packages', () => {
  expect(packagesLine({ VIP: 2, Regular: 1 })).toBe('2 × VIP, 1 × Regular');
  expect(packagesLine({ VIP: 0, '': 3, Odd: 1.5 })).toBeNull();
  expect(packagesLine({})).toBeNull();
  expect(packagesLine(null)).toBeNull();
});

it('says who is staying', () => {
  expect(guestsLine(2, 1)).toBe('2 adults, 1 child');
  expect(guestsLine(1, 0)).toBe('1 adult');
  expect(guestsLine(1, 3)).toBe('1 adult, 3 children');
  expect(guestsLine(null, null)).toBeNull();
  expect(guestsCount(3)).toBe('3 guests');
  expect(guestsCount(1)).toBe('1 guest');
  expect(guestsCount(null)).toBeNull();
  expect(nightsLabel(1)).toBe('1 night');
  expect(nightsLabel(2)).toBe('2 nights');
});

it('opens Apple Maps on iOS and Google Maps elsewhere, encoded', () => {
  expect(mapsUrl('Eko Hotel, Lagos', 'ios')).toBe(
    'https://maps.apple.com/?q=Eko%20Hotel%2C%20Lagos',
  );
  expect(mapsUrl(' 1 Ade & Co St ', 'android')).toBe(
    'https://maps.google.com/?q=1%20Ade%20%26%20Co%20St',
  );
});

it('writes days with their times', () => {
  expect(dayAt('2026-10-18', '19:00:00')).toBe('Sun 18 Oct · 7:00 pm');
  expect(dayAt('2026-10-15', '14:00', 'from')).toBe('Thu 15 Oct · from 2:00 pm');
  expect(dayAt('2026-10-17', '12:00:00', 'by')).toBe('Sat 17 Oct · by 12:00 pm');
  expect(dayAt('2026-10-17', null, 'by')).toBe('Sat 17 Oct');
  expect(eventWhen('2026-10-18', '2026-10-18', '19:00')).toBe('Sun 18 Oct · 7:00 pm');
  expect(eventWhen('2026-10-18', '2026-10-19', '19:00')).toBe('Sun 18 Oct – Mon 19 Oct · 7:00 pm');
  expect(eventWhen('2026-10-18', '2026-10-19', null)).toBe('Sun 18 Oct – Mon 19 Oct');
});

it('joins the address parts that exist', () => {
  expect(joinAddress(['12 Marina Rd', null, ' Lagos ', ''])).toBe('12 Marina Rd, Lagos');
  expect(joinAddress([null, undefined, ' '])).toBeNull();
});

describe('joinAddress — no repeated place', () => {
  it('leaves out a city or state the address already ends with or contains as a part', () => {
    expect(joinAddress(['Plot 14, Victoria Island, Lagos', 'Lagos', 'Lagos'])).toBe(
      'Plot 14, Victoria Island, Lagos',
    );
    expect(joinAddress(['12 Bourdillon Road, Ikoyi', 'Lagos', 'Lagos'])).toBe(
      '12 Bourdillon Road, Ikoyi, Lagos',
    );
    expect(joinAddress(['3 Marina', 'lagos ', 'Lagos'])).toBe('3 Marina, lagos');
  });
});

describe('paymentLine', () => {
  const row = { payment_status: 'refunded', total_amount: 300000 };
  it('names a part refund’s amount; a full one is Refunded, one with no amount isn’t confirmed', () => {
    expect(paymentLine('hotel', { ...row, refund_amount: 150000 })).toBe('₦150,000 refunded');
    expect(paymentLine('hotel', { ...row, refund_amount: 300000 })).toBe('Refunded');
    expect(paymentLine('hotel', row)).toBe('Refund not confirmed');
    expect(
      paymentLine('apartment', { ...row, payment_status: 'partially_refunded', refund_amount: 5 }),
    ).toBe('₦5 refunded');
    expect(paymentLine('hotel', { ...row, payment_status: 'completed' })).toBe('Paid');
  });
});

describe('paymentWord', () => {
  it('says Paid for each table’s paid spelling', () => {
    expect(paymentWord('event', 'completed')).toBe('Paid');
    expect(paymentWord('hotel', 'completed')).toBe('Paid');
    expect(paymentWord('apartment', 'paid')).toBe('Paid');
  });

  it('says Refunded, never Not paid, for money that went back', () => {
    expect(paymentWord('event', 'refunded')).toBe('Refunded');
    expect(paymentWord('hotel', 'refunded')).toBe('Refunded');
    expect(paymentWord('apartment', 'refunded')).toBe('Refunded');
    expect(paymentWord('apartment', 'partially_refunded')).toBe('Partly refunded');
  });

  it.each([
    ['event', 'pending'],
    ['event', 'failed'],
    ['hotel', null],
    ['apartment', 'completed'],
    ['event', 'paid'],
  ] as const)('%s %s is Not paid', (kind, status) => {
    expect(paymentWord(kind, status)).toBe('Not paid');
  });
});

describe('moneyBack', () => {
  const row = (payment_status: string, refund_amount?: number | null) => ({
    payment_status,
    total_amount: 1000,
    refund_amount,
  });
  it('goes by the amount: hotels store "refunded" for a part of it too', () => {
    expect(moneyBack(row('refunded', 250))).toBe('part');
    expect(moneyBack(row('refunded', 1000))).toBe('full');
    expect(moneyBack(row('refunded'))).toBe('unconfirmed');
    expect(moneyBack(row('partially_refunded', null))).toBe('unconfirmed');
    expect(moneyBack(row('partially_refunded', 250))).toBe('part');
    expect(moneyBack(row('completed'))).toBe('none');
  });
});

describe('directionsTo', () => {
  it('names the place, so a city alone still finds it', () => {
    expect(directionsTo('Harbour Suites', 'Ikeja, Lagos')).toBe('Harbour Suites, Ikeja, Lagos');
    expect(directionsTo('Eko Hotel', 'Eko Hotel, Lagos')).toBe('Eko Hotel, Lagos');
    expect(directionsTo(null, 'Eko Hotel, Lagos')).toBe('Eko Hotel, Lagos');
  });
  it('an online event has nowhere to go', () => {
    expect(directionsTo(null, 'Lagos', true)).toBeNull();
    expect(directionsTo(null, 'Online event')).toBeNull();
    expect(directionsTo(null, 'Virtual Reality Lounge, Lagos')).not.toBeNull();
    expect(directionsTo('Harbour Suites', null)).toBeNull();
  });
});
