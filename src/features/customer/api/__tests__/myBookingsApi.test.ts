import { isFallback } from '@/features/customer/api/fallback';
import { fetchMyBookings } from '@/features/customer/api/myBookingsApi';
import { mineBody } from '@/features/customer/schemas/bookings';

import { fakeRequester } from './fakeRequester';

// The contract's example (web docs/mobile/CUSTOMER_BOOKINGS_API.md §1), filled in.
const mine = {
  events: [
    {
      id: 'e1',
      status: 'confirmed',
      payment_status: 'completed',
      booking_date: '2026-11-01',
      booking_time: '19:00:00',
      guests: 2,
      total_amount: 5000,
      discount_amount: 0,
      seat_assignments: [],
      ticket_details: {},
      checked_in: false,
      checked_in_at: null,
      created_at: '2026-10-01T10:00:00Z',
      listing: {
        id: 'l1',
        title: 'Afrobeats night',
        image: 'https://cdn.example/a.jpg',
        thumbnail_url: 'https://cdn.example/a.jpg',
        location: 'Eko Hotel',
        event_date: '2026-11-01T00:00:00',
        event_time: '2026-11-01T18:00:00+00:00',
        require_dynamic_ticket: true,
      },
      tickets: [{ id: 't1', ticket_type: 'VIP', ticket_index: 1, checked_in_at: null }],
    },
  ],
  hotels: [
    {
      id: 'h1',
      booking_status: 'confirmed',
      payment_status: 'completed',
      check_in_date: '2026-11-01',
      check_out_date: '2026-11-03',
      adults: 2,
      children: 0,
      total_price: 50000,
      total_amount: 50000,
      breakfast_total: 0,
      airport_transfer: false,
      discount_amount: 0,
      check_in_code: 'ABCD1234',
      checked_in_at: null,
      checked_out_at: null,
      created_at: '2026-10-01T10:00:00Z',
      room_number: 204,
      room_type: { id: 'rt1', name: 'Deluxe' },
      hotel: { id: 'ho1', name: 'Harbour Suites', city: 'Ikeja', state: 'Lagos', image: null },
    },
  ],
  apartments: [
    {
      id: 'a1',
      booking_status: 'confirmed',
      payment_status: 'paid',
      check_in_date: '2026-11-01',
      check_out_date: '2026-11-04',
      number_of_nights: 3,
      number_of_guests: 2,
      total_amount: 150000,
      discount_amount: 0,
      airport_transfer: false,
      checked_in_at: null,
      checked_out_at: null,
      cancelled_at: null,
      refund_status: null,
      created_at: '2026-10-01T10:00:00Z',
      apartment: {
        id: 'ap1',
        name: 'Lekki Loft',
        city: 'Lagos',
        state: 'Lagos',
        area: 'Lekki',
        image: 'https://cdn.example/l.jpg',
      },
    },
  ],
};

it('GETs /api/bookings/mine (all three lists) with the /mine schema, never idempotent', async () => {
  const { client, calls } = fakeRequester({ body: mine });
  await fetchMyBookings(client);
  expect(calls).toHaveLength(1);
  expect(calls[0]?.path).toBe('/api/bookings/mine');
  expect(calls[0]?.opts.schema).toBe(mineBody);
  expect(calls[0]?.opts.method ?? 'GET').toBe('GET');
  expect('idempotent' in (calls[0]?.opts ?? {})).toBe(false);
  expect('body' in (calls[0]?.opts ?? {})).toBe(false);
});

it('passes an abort signal through', async () => {
  const { client, calls } = fakeRequester({ body: mine });
  const signal = new AbortController().signal;
  await fetchMyBookings(client, signal);
  expect(calls[0]?.opts.signal).toBe(signal);
});

it('maps /mine rows into the RLS row shapes', async () => {
  const { client } = fakeRequester({ body: mine });
  const r = await fetchMyBookings(client);
  expect(r).toEqual({
    ok: true,
    value: {
      received_tickets: [],
      events: [
        {
          id: 'e1',
          status: 'confirmed',
          payment_status: 'completed',
          total_amount: 5000,
          booking_date: '2026-11-01',
          booking_time: '19:00:00',
          guests: 2,
          ticket_details: {},
          seat_assignments: [],
          created_at: '2026-10-01T10:00:00Z',
          listing: {
            id: 'l1',
            title: 'Afrobeats night',
            location: 'Eko Hotel',
            media_urls: ['https://cdn.example/a.jpg'],
            event_date: '2026-11-01T00:00:00',
            event_end_date: null,
            event_time: '2026-11-01T18:00:00+00:00',
            require_dynamic_ticket: true,
            thumbnail_url: 'https://cdn.example/a.jpg',
          },
          tickets: [{ id: 't1', ticket_type: 'VIP', ticket_index: 1, checked_in_at: null }],
        },
      ],
      hotels: [
        {
          id: 'h1',
          check_in_date: '2026-11-01',
          check_out_date: '2026-11-03',
          adults: 2,
          children: 0,
          payment_status: 'completed',
          total_amount: 50000,
          booking_status: 'confirmed',
          checked_in: null,
          checked_in_at: null,
          checked_out_at: null,
          check_in_code: 'ABCD1234',
          created_at: '2026-10-01T10:00:00Z',
          room_number: '204',
          room_type: { id: 'rt1', name: 'Deluxe' },
          hotel: {
            id: 'ho1',
            name: 'Harbour Suites',
            city: 'Ikeja',
            state: 'Lagos',
            address: null,
            image_urls: null,
            check_in_time: null,
            check_out_time: null,
            thumbnail_url: null,
          },
        },
      ],
      apartments: [
        {
          id: 'a1',
          check_in_date: '2026-11-01',
          check_out_date: '2026-11-04',
          number_of_nights: 3,
          number_of_guests: 2,
          payment_status: 'paid',
          total_amount: 150000,
          booking_status: 'confirmed',
          checked_in_at: null,
          checked_out_at: null,
          created_at: '2026-10-01T10:00:00Z',
          apartment: {
            id: 'ap1',
            name: 'Lekki Loft',
            city: 'Lagos',
            state: 'Lagos',
            area: 'Lekki',
            address: null,
            image_urls: ['https://cdn.example/l.jpg'],
            check_in_time: null,
            check_out_time: null,
            thumbnail_url: null,
          },
        },
      ],
    },
  });
});

it('keeps hidden-listing titles and null embeds and titles', async () => {
  const e = mine.events[0];
  const h = mine.hotels[0];
  const body = {
    events: [{ ...e, listing: { ...e?.listing, title: null, image: null } }],
    hotels: [{ ...h, hotel: null, room_type: null, room_number: null }],
    apartments: [],
  };
  const { client } = fakeRequester({ body });
  const r = await fetchMyBookings(client);
  if (!r.ok || 'fallback' in r.value) throw new Error('expected rows');
  expect(r.value.events[0]?.listing?.title).toBeNull();
  expect(r.value.events[0]?.listing?.media_urls).toBeNull();
  expect(r.value.hotels[0]?.hotel).toBeNull();
  expect(r.value.hotels[0]?.room_number).toBeNull();
});

it('a missing list is a validation failure (all three are always asked for)', async () => {
  const { client } = fakeRequester({ body: { events: [], hotels: [] } });
  expect(await fetchMyBookings(client)).toEqual({ ok: false, error: { kind: 'validation' } });
});

it.each([{ kind: 'notFound' }, { kind: 'notFound', code: 'not_found' }] as const)(
  'a 404 (%p) means the deploy lacks the route: fall back to the RLS reads',
  async (error) => {
    const { client } = fakeRequester({ error });
    expect(await fetchMyBookings(client)).toEqual({ ok: true, value: { fallback: true } });
  },
);

it.each([
  { kind: 'unavailable', status: 503, code: 'fetch_failed' },
  { kind: 'auth' },
  { kind: 'rateLimited', retryAfterSec: 5 },
] as const)('other failures pass through: %p', async (error) => {
  const { client } = fakeRequester({ error });
  expect(await fetchMyBookings(client)).toEqual({ ok: false, error });
});

it('isFallback tells the fallback from rows', () => {
  expect(isFallback({ fallback: true })).toBe(true);
  expect(isFallback({ events: [], hotels: [], apartments: [] })).toBe(false);
});

describe('received tickets and sharing fields', () => {
  const T = '0b6c8a52-7a0e-4d3f-9a55-6a1f7d1a2b3c';
  const KEY = '0123456789abcdef0123456789abcdef';
  const url = `https://bookhushly.com/t/${T}?k=${KEY}`;
  const group = {
    booking_id: 'b9',
    from_name: 'Ada',
    listing: mine.events[0]?.listing,
    tickets: [
      {
        id: T,
        ticket_type: 'VIP',
        ticket_index: 1,
        checked_in_at: null,
        seat: 'B7',
        print_url: url,
      },
    ],
  };

  it('an older deploy without received_tickets reads as none', async () => {
    const { client } = fakeRequester({ body: mine });
    const r = await fetchMyBookings(client);
    if (!r.ok || 'fallback' in r.value) throw new Error('expected rows');
    expect(r.value.received_tickets).toEqual([]);
  });

  it('reads holder, print_url, shared_to and pending_to on the buyer tickets', async () => {
    const e = mine.events[0];
    const t = { id: T, ticket_type: 'VIP', ticket_index: 1, checked_in_at: null };
    const body = {
      ...mine,
      events: [
        {
          ...e,
          tickets: [
            { ...t, holder: 'me', print_url: url, shared_to: null, pending_to: 'p@x.com' },
            {
              ...t,
              id: 't2',
              ticket_index: 2,
              holder: 'other',
              print_url: null,
              shared_to: 'f@x.com',
              pending_to: null,
            },
          ],
        },
      ],
    };
    const { client } = fakeRequester({ body });
    const r = await fetchMyBookings(client);
    if (!r.ok || 'fallback' in r.value) throw new Error('expected rows');
    expect(r.value.events[0]?.tickets).toEqual([
      { ...t, holder: 'me', print_url: url, shared_to: null, pending_to: 'p@x.com' },
      {
        ...t,
        id: 't2',
        ticket_index: 2,
        holder: 'other',
        print_url: null,
        shared_to: 'f@x.com',
        pending_to: null,
      },
    ]);
  });

  it('reads a received group', async () => {
    const { client } = fakeRequester({ body: { ...mine, received_tickets: [group] } });
    const r = await fetchMyBookings(client);
    if (!r.ok || 'fallback' in r.value) throw new Error('expected rows');
    expect(r.value.received_tickets).toHaveLength(1);
    expect(r.value.received_tickets[0]).toMatchObject({
      booking_id: 'b9',
      from_name: 'Ada',
      tickets: [{ id: T, seat: 'B7', print_url: url }],
    });
  });

  it('strips any contact field a received group might carry', async () => {
    const leaky = { ...group, email: 'buyer@x.com', phone: '+234', customer_email: 'b@x.com' };
    const { client } = fakeRequester({ body: { ...mine, received_tickets: [leaky] } });
    const r = await fetchMyBookings(client);
    if (!r.ok || 'fallback' in r.value) throw new Error('expected rows');
    expect(JSON.stringify(r.value.received_tickets)).not.toMatch(/buyer@x|\+234|b@x\.com/);
  });

  it('a bad print_url falls back to the bare link for that ticket only', async () => {
    const bad = {
      ...group,
      tickets: [
        { ...(group.tickets[0] ?? {}), print_url: `https://evil.example/t/${T}` },
        { ...(group.tickets[0] ?? {}), id: 'r2', ticket_index: 2 },
      ],
    };
    const e = mine.events[0];
    const buyer = { id: T, ticket_type: 'VIP', ticket_index: 1, checked_in_at: null };
    const body = {
      ...mine,
      events: [{ ...e, tickets: [{ ...buyer, holder: 'me', print_url: 'nope' }] }],
      received_tickets: [bad],
    };
    const { client } = fakeRequester({ body });
    const r = await fetchMyBookings(client);
    if (!r.ok || 'fallback' in r.value) throw new Error('expected rows');
    expect(r.value.events[0]?.tickets?.[0]).toMatchObject({ holder: 'me', print_url: null });
    expect(r.value.received_tickets[0]?.tickets.map((t) => t.print_url)).toEqual([null, url]);
  });

  it.each([
    ['a null event_date', { ...group, listing: { ...group.listing, event_date: null } }],
    ['a null listing', { ...group, listing: null }],
    ['no tickets list', { ...group, tickets: null }],
  ])('a received group with %s is dropped on its own; the rest survives', async (_, broken) => {
    const other = { ...group, booking_id: 'b10' };
    const { client } = fakeRequester({
      body: { ...mine, received_tickets: [broken, other] },
    });
    const r = await fetchMyBookings(client);
    if (!r.ok || 'fallback' in r.value) throw new Error('expected rows');
    expect(r.value.events).toHaveLength(1);
    expect(r.value.hotels).toHaveLength(1);
    expect(r.value.received_tickets.map((g) => g.booking_id)).toEqual(['b10']);
  });
});
