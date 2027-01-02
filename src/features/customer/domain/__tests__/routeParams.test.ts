import {
  bookingIdParam,
  bookingRefParams,
  categoryParam,
  checkoutParams,
  searchParams,
  listingRefParams,
  pagerIndexParam,
  resultsParams,
} from '@/features/customer/domain/routeParams';

const ID = '0b6f1f4e-2c1a-4f6e-9a39-6f0e7d2b9c11';

it('accepts the three kinds with a UUID', () => {
  expect(bookingRefParams('event', ID)).toEqual({ kind: 'event', id: ID });
  expect(bookingRefParams('hotel', ID)).toEqual({ kind: 'hotel', id: ID });
  expect(bookingRefParams('apartment', ID)).toEqual({ kind: 'apartment', id: ID });
});

it.each<[unknown, unknown]>([
  ['events', ID],
  ['Event', ID],
  [undefined, ID],
  [['event'], ID],
  ['event', 'e1'],
  ['event', ''],
  ['event', "1' or '1'='1"],
  ['event', [ID]],
  ['event', undefined],
])('rejects kind %p with id %p', (kind, id) => {
  expect(bookingRefParams(kind, id)).toBeNull();
});

it('reads a booking id param', () => {
  expect(bookingIdParam(ID)).toBe(ID);
  expect(bookingIdParam('h1')).toBeNull();
  expect(bookingIdParam(undefined)).toBeNull();
});

it('takes a pager index within the tickets, else the first', () => {
  expect(pagerIndexParam('0', 3)).toBe(0);
  expect(pagerIndexParam('2', 3)).toBe(2);
  expect(pagerIndexParam(undefined, 3)).toBe(0);
  expect(pagerIndexParam('3', 3)).toBe(0);
  expect(pagerIndexParam('-1', 3)).toBe(0);
  expect(pagerIndexParam('1.5', 3)).toBe(0);
  expect(pagerIndexParam('1e1', 3)).toBe(0);
  expect(pagerIndexParam(' 1', 3)).toBe(0);
  expect(pagerIndexParam(['1'], 3)).toBe(0);
  expect(pagerIndexParam('1', 0)).toBe(0);
});

describe('listingRefParams', () => {
  it('accepts hotel, apartment and event with a UUID', () => {
    expect(listingRefParams('hotel', ID)).toEqual({ kind: 'hotel', id: ID });
    expect(listingRefParams('apartment', ID)).toEqual({ kind: 'apartment', id: ID });
    expect(listingRefParams('event', ID)).toEqual({ kind: 'event', id: ID });
  });

  it.each<[unknown, unknown]>([
    ['hotels', ID],
    ['listing', ID],
    [undefined, ID],
    ['hotel', 'h1'],
    ['hotel', [ID]],
    ['hotel', undefined],
  ])('rejects kind %p with id %p', (kind, id) => {
    expect(listingRefParams(kind, id)).toBeNull();
  });
});

describe('searchParams', () => {
  it('reads the category (null when odd) and a sanitised query', () => {
    expect(searchParams({ category: 'events', q: ' Lekki (Phase 1) ' })).toEqual({
      category: 'events',
      q: 'Lekki Phase 1',
    });
    expect(searchParams({ category: 'cars', q: ['x'] })).toEqual({ category: null, q: '' });
    expect(searchParams({})).toEqual({ category: null, q: '' });
  });
});

describe('resultsParams', () => {
  it('reads the category and a sanitised query, state (as region) and city', () => {
    expect(
      resultsParams({ category: 'events', q: ' Lagos, Lekki (Phase 1) ', region: 'Lagos' }),
    ).toEqual({ category: 'events', q: 'Lagos Lekki Phase 1', state: 'Lagos' });
    expect(resultsParams({ category: 'serviced_apartments', city: 'Port Harcourt' })).toEqual({
      category: 'serviced_apartments',
      q: '',
      city: 'Port Harcourt',
    });
  });

  it('an unknown category is hotels; odd or empty values are dropped', () => {
    expect(resultsParams({ category: 'flights', q: ['a', 'b'], region: '  ', city: 7 })).toEqual({
      category: 'hotels',
      q: '',
    });
    expect(resultsParams({})).toEqual({ category: 'hotels', q: '' });
  });

  it('"when" is the weekend, for events only', () => {
    expect(resultsParams({ category: 'events', when: 'weekend' }).when).toBe('weekend');
    expect(resultsParams({ category: 'hotels', when: 'weekend' }).when).toBeUndefined();
    expect(resultsParams({ category: 'events', when: 'never' }).when).toBeUndefined();
  });

  it('categoryParam is null for anything else', () => {
    expect(categoryParam('hotels')).toBe('hotels');
    expect(categoryParam('Hotels')).toBeNull();
    expect(categoryParam(undefined)).toBeNull();
  });
});

describe('checkoutParams', () => {
  const L = '0b6f1f4e-2c1a-4f6e-9a39-6f0e7d2b9c11';
  const R = '7d1c2b3a-4e5f-4a6b-8c7d-9e0f1a2b3c4d';

  it('reads the kind, listing, room type and rate', () => {
    expect(checkoutParams({ kind: 'hotel', listingId: L, roomType: R, rate: R })).toEqual({
      kind: 'hotel',
      listingId: L,
      roomTypeId: R,
      rateId: R,
    });
  });

  it('drops an off-shape room type or rate, and refuses an unknown kind or id', () => {
    expect(checkoutParams({ kind: 'event', listingId: L, roomType: 'x', rate: ['a'] })).toEqual({
      kind: 'event',
      listingId: L,
      roomTypeId: null,
      rateId: null,
    });
    expect(checkoutParams({ kind: 'flight', listingId: L })).toBeNull();
    expect(checkoutParams({ kind: 'hotel', listingId: 'nope' })).toBeNull();
  });
});
