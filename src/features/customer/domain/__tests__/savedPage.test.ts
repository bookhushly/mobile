import type { SavedItem, SavedKind } from '@/features/customer/api/savedDb';
import type { MyBooking } from '@/features/customer/domain/myBookings';
import {
  longRange,
  namesPlace,
  savedAgo,
  savedPage,
  type FactsRead,
  type SavedFacts,
} from '@/features/customer/domain/savedPage';
import type {
  SavedApartmentFacts,
  SavedEventFacts,
  SavedHotelFacts,
} from '@/features/customer/schemas/savedFacts';

const TODAY = '2026-12-25';
const NOW = Date.parse(`${TODAY}T11:00:00Z`);

const item = (kind: SavedKind, id: string, p: Partial<SavedItem> = {}): SavedItem => ({
  id: `s-${id}`,
  listingId: id,
  kind,
  title: `Saved ${id}`,
  image: null,
  location: 'Lagos',
  createdAt: '2026-12-04T10:00:00Z',
  ...p,
});
const event = (id: string, day: string, p: Partial<SavedEventFacts> = {}): SavedEventFacts => ({
  id,
  title: `Event ${id}`,
  location: 'Terra Kulture, Lagos',
  media_urls: null,
  price: 15000,
  event_date: `${day}T00:00:00`,
  event_time: `${day}T19:00:00+00:00`,
  event_end_date: null,
  active: true,
  availability: 'available',
  total_tickets: 500,
  remaining_tickets: 400,
  ticket_packages: [],
  low_stock_threshold: null,
  ...p,
});
const hotel = (id: string, p: Partial<SavedHotelFacts> = {}): SavedHotelFacts => ({
  id,
  name: `Hotel ${id}`,
  city: 'Abuja',
  image_urls: null,
  min_room_price: 60000,
  ...p,
});
const flat = (id: string): SavedApartmentFacts => ({
  id,
  name: `Flat ${id}`,
  area: 'Yaba',
  city: 'Lagos',
  image_urls: null,
  price_per_night: 45000,
  price_per_week: null,
  price_per_month: null,
});
const readOf = <T extends { id: string }>(rows: T[], gone: string[] = []): FactsRead<T> => ({
  asked: new Set([...rows.map((r) => r.id), ...gone]),
  rows: new Map(rows.map((r) => [r.id, r])),
});
const facts = (p: Partial<SavedFacts> = {}): SavedFacts => ({
  event: undefined,
  hotel: undefined,
  apartment: undefined,
  ...p,
});
const booking = (p: Partial<MyBooking> = {}): MyBooking => ({
  kind: 'hotel',
  id: 'b1',
  title: 'The Lagoon House',
  place: 'Ikoyi, Lagos',
  start: '2027-01-23',
  end: '2027-01-30',
  time: null,
  status: 'Confirmed',
  tone: 'success',
  paid: true,
  pending: false,
  when: 'upcoming',
  next: '',
  imageUrl: null,
  createdAt: null,
  listingId: 'h9',
  ...p,
});
type Input = Parameters<typeof savedPage>[0];
const page = (p: Partial<Input>) =>
  savedPage({
    items: [],
    facts: facts(),
    bookings: [],
    settled: true,
    name: 'Ada Okafor',
    today: TODAY,
    nowMs: NOW,
    ...p,
  });

it.each([
  ['2026-12-25T08:00:00Z', 'today'],
  ['2026-12-24T08:00:00Z', 'yesterday'],
  ['2026-12-22T08:00:00Z', '3 days ago'],
  ['2026-12-15T08:00:00Z', 'last week'],
  ['2026-12-04T08:00:00Z', '3 weeks ago'],
  ['2026-10-04T08:00:00Z', 'in October'],
  ['2025-10-04T08:00:00Z', 'in October 2025'],
  // 23:30 UTC is already the next day in Lagos.
  ['2026-12-24T23:30:00Z', 'today'],
  ['', null],
])('saved at %s reads %s', (at, words) => {
  expect(savedAgo(at, TODAY)).toBe(words);
});

it('writes a range in full, naming the month once when it is the same', () => {
  expect(longRange('2027-01-23', '2027-01-30')).toBe('23 to 30 January');
  expect(longRange('2027-01-30', '2027-02-02')).toBe('30 January to 2 February');
});

it('an event is in a place only when its location says so', () => {
  expect(namesPlace('Eko Hotel, Lagos', 'Lagos')).toBe(true);
  expect(namesPlace('eko hotel lagos', 'Lagos')).toBe(true);
  expect(namesPlace('12 Lagos Street, Abuja', 'Lagos')).toBe(false);
  expect(namesPlace('Terra Kulture', 'Lagos')).toBe(false);
  expect(namesPlace(null, 'Lagos')).toBe(false);
});

it('the next saved event leads, by name, with how soon it is and when they saved it', () => {
  const r = page({
    items: [item('event', 'late'), item('event', 'soon')],
    facts: facts({ event: readOf([event('late', '2027-03-01'), event('soon', '2027-01-06')]) }),
  });
  expect(r.lead).toMatchObject({
    heading: 'Ada, Event soon is in 12 days',
    sub: 'You saved it 3 weeks ago. Tickets still available.',
    left: { label: 'When', value: 'Wed 6 Jan', line: '8:00 pm' },
    right: { label: 'Tickets', line: 'Terra Kulture, Lagos' },
    price: { amount: 15000 },
  });
  expect(r.events.map((e) => e.title)).toEqual(['Event late']);
});

it.each([
  ['2026-12-25', 'Event x is today'],
  ['2026-12-26', 'Event x is tomorrow'],
])('on %s it says %s, and no name when there is none', (day, heading) => {
  const r = page({
    name: null,
    items: [item('event', 'x')],
    facts: facts({ event: readOf([event('x', day)]) }),
  });
  expect(r.lead?.heading).toBe(heading);
});

it('an email is not a name to greet with', () => {
  const r = page({
    name: 'ada@example.com',
    items: [item('hotel', 'h1')],
    facts: facts({ hotel: readOf([hotel('h1')]) }),
  });
  expect(r.lead?.heading).toBe('Still thinking about Hotel h1?');
});

it('never leads with what they can’t get or already have', () => {
  const r = page({
    items: ['sold', 'off', 'mine', 'started'].map((id) => item('event', id)),
    facts: facts({
      event: readOf([
        event('sold', '2027-01-02', { remaining_tickets: 0 }),
        event('off', '2027-01-03', { active: false }),
        event('mine', '2027-01-04'),
        event('started', TODAY, { event_time: `${TODAY}T09:00:00+00:00` }),
      ]),
    }),
    bookings: [
      booking({ kind: 'event', listingId: 'mine', start: '2027-01-04', end: '2027-01-04' }),
    ],
  });
  expect(r.lead).toBeNull();
  expect(r.events.map((e) => [e.title, e.note])).toEqual([
    ['Event started', 'Started'],
    ['Event sold', 'Sold out'],
    ['Event off', 'Not on sale'],
    ['Event mine', 'You have tickets'],
  ]);
});

it('with no event coming up, the newest saved stay leads and is not listed twice', () => {
  const r = page({
    items: [item('hotel', 'h1'), item('apartment', 'a1', { createdAt: '2026-10-04T10:00:00Z' })],
    facts: facts({ hotel: readOf([hotel('h1')]), apartment: readOf([flat('a1')]) }),
  });
  expect(r.lead).toMatchObject({
    heading: 'Ada, still thinking about Hotel h1?',
    sub: 'You saved it 3 weeks ago.',
    left: null,
  });
  expect(r.stays).toHaveLength(1);
  expect(r.stays[0]).toMatchObject({ title: 'Flat a1', line: 'Yaba · saved in October' });
});

it('a stay they booked never leads', () => {
  const r = page({
    items: [item('hotel', 'h1'), item('hotel', 'h2')],
    facts: facts({ hotel: readOf([hotel('h1'), hotel('h2')]) }),
    bookings: [booking({ listingId: 'h1' })],
  });
  expect(r.lead?.title).toBe('Hotel h2');
  expect(r.stays[0]).toMatchObject({ title: 'Hotel h1', note: 'You’ve booked this' });
});

describe('while you’re in…', () => {
  const items = [item('event', 'lead'), item('event', 'in'), item('event', 'where')];
  const rows = [
    event('lead', '2027-01-06'),
    event('in', '2027-01-26', { location: 'Landmark Centre, Lagos' }),
    event('where', '2027-01-26', { location: 'Landmark Centre' }),
  ];
  it('lists saved events during a booked stay in the same place', () => {
    const r = page({ items, facts: facts({ event: readOf(rows) }), bookings: [booking()] });
    expect(r.during).toHaveLength(1);
    expect(r.during[0]).toMatchObject({
      place: 'Lagos',
      line: 'You’re at The Lagoon House, 23 to 30 January',
      events: [{ title: 'Event in', tag: 'Night 4 of your stay' }],
    });
    // Where it is isn't said, so nothing is claimed about it.
    expect(r.events.map((e) => e.title)).toEqual(['Event where']);
  });
  it.each<[string, Partial<MyBooking>]>([
    ['another city', { place: 'Garki, FCT' }],
    ['other dates', { start: '2027-02-01', end: '2027-02-04' }],
    ['unpaid', { paid: false, status: 'Pending payment' }],
    ['cancelled', { status: 'Cancelled' }],
    ['over', { when: 'past' }],
    ['no place', { place: null }],
  ])('not for a stay that is %s', (_why, p) => {
    const r = page({ items, facts: facts({ event: readOf(rows) }), bookings: [booking(p)] });
    expect(r.during).toEqual([]);
    expect(r.events).toHaveLength(2);
  });
  it('Abuja is Abuja, and the last day is the day they leave', () => {
    const r = page({
      items,
      facts: facts({
        event: readOf([
          event('lead', '2027-01-06'),
          event('in', '2027-01-30', { location: 'ICC, Abuja' }),
        ]),
      }),
      bookings: [booking({ place: 'Garki, FCT' })],
    });
    expect(r.during[0]).toMatchObject({
      place: 'Abuja',
      events: [{ tag: 'The day you leave' }],
    });
  });
  // A shared state or area is not the same place.
  it.each<[string, Partial<MyBooking>, string]>([
    ['Ogbomosho', { place: 'Ogbomosho, Oyo' }, 'Mapo Hall, Ibadan, Oyo'],
    ['Port Harcourt', { place: 'GRA, Port Harcourt', kind: 'apartment' }, 'GRA, Ikeja'],
  ])('a stay in %s doesn’t claim an event elsewhere', (_place, p, location) => {
    const r = page({
      items,
      facts: facts({
        event: readOf([event('lead', '2027-01-06'), event('in', '2027-01-26', { location })]),
      }),
      bookings: [booking(p)],
    });
    expect(r.during).toEqual([]);
  });
  it('outside Lagos and Abuja it names the city', () => {
    const r = page({
      items,
      facts: facts({
        event: readOf([
          event('lead', '2027-01-06'),
          event('in', '2027-01-23', { location: 'Port Harcourt' }),
        ]),
      }),
      bookings: [booking({ place: 'Port Harcourt, Rivers' })],
    });
    expect(r.during[0]).toMatchObject({
      place: 'Port Harcourt',
      events: [{ tag: 'Night 1 of your stay' }],
    });
  });
});

it('what closed or ended says so, last; what couldn’t be read is not called closed', () => {
  const r = page({
    items: [
      item('event', 'gone'),
      item('event', 'ended'),
      item('event', 'open'),
      item('hotel', 'closed'),
      item('hotel', 'h1'),
      item('apartment', 'a1'),
    ],
    facts: facts({
      event: readOf([event('ended', '2026-12-20'), event('open', '2027-01-06')], ['gone']),
      hotel: readOf([hotel('h1')], ['closed']),
    }),
  });
  expect(r.lead?.title).toBe('Event open');
  expect(r.events.map((e) => [e.state, e.line])).toEqual([
    ['ended', 'This event has ended'],
    ['gone', 'This listing isn’t available right now'],
  ]);
  expect(r.stays.map((s) => [s.title, s.state, s.price])).toEqual([
    ['Hotel h1', 'live', { amount: 60000, unit: 'night', prefix: 'From' }],
    ['Saved a1', 'unknown', null],
    ['Saved closed', 'gone', null],
  ]);
});

it('an event over several days has not ended until its last day has', () => {
  const r = page({
    items: [item('event', 'fest')],
    facts: facts({
      event: readOf([event('fest', '2026-12-24', { event_end_date: `${TODAY}T00:00:00` })]),
    }),
  });
  expect(r.events[0]).toMatchObject({ state: 'live', note: 'Started' });
});

it('offline, everything saved is still listed with what was kept', () => {
  const r = page({ items: [item('event', 'e1'), item('hotel', 'h1')] });
  expect(r.lead?.heading).toBe('Ada, still thinking about Saved h1?');
  expect(r.events[0]).toMatchObject({ state: 'unknown', line: 'Lagos · saved 3 weeks ago' });
});

it('an evening event with no end date is still on after midnight, and over by morning', () => {
  const at = (time: string) =>
    page({
      items: [item('event', 'late')],
      facts: facts({ event: readOf([event('late', '2026-12-24')]) }),
      nowMs: Date.parse(`${TODAY}T${time}+01:00`),
    }).events[0]?.state;
  expect(at('01:30:00')).toBe('live');
  expect(at('06:30:00')).toBe('ended');
});

describe('when their bookings aren’t known', () => {
  const p = {
    items: [item('event', 'e1'), item('hotel', 'h1')],
    facts: facts({
      event: readOf([event('e1', '2027-01-06')]),
      hotel: readOf([hotel('h1')]),
    }),
  };
  it('an event leads without claiming they have no ticket', () => {
    expect(page(p).lead).toMatchObject({ title: 'Event e1', unsure: false });
    expect(page({ ...p, bookings: null }).lead).toMatchObject({ title: 'Event e1', unsure: true });
    // The offline copy: a booking with no listing id.
    const offline = booking({ kind: 'event' });
    delete offline.listingId;
    expect(page({ ...p, bookings: [offline] }).lead?.unsure).toBe(true);
  });
  it('a stay is not asked about', () => {
    expect(page({ ...p, items: [item('hotel', 'h1')], bookings: null }).lead).toBeNull();
  });
  it('nothing leads until everything has settled, and nothing is hidden', () => {
    const r = page({ ...p, settled: false });
    expect(r.lead).toBeNull();
    expect([...r.events, ...r.stays].map((c) => c.title)).toEqual(['Event e1', 'Hotel h1']);
  });
});
