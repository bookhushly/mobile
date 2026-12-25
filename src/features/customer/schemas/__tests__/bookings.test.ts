import {
  APARTMENT_BOOKING_COLUMNS,
  EVENT_BOOKING_COLUMNS,
  HOTEL_BOOKING_COLUMNS,
  apartmentBookingRow,
  eventBookingRow,
  eventTicket,
  hotelBookingRow,
} from '@/features/customer/schemas/bookings';

// Shapes as PostgREST returns them (listings.event_date is `timestamp`, event_time `timestamptz`).
const event = {
  id: 'e1',
  status: 'confirmed',
  payment_status: 'completed',
  booking_date: '2026-10-18',
  booking_time: '19:00:00',
  guests: 2,
  ticket_details: { Regular: 2 },
  seat_assignments: [{ ticket_type: 'Regular', seat: 'A1' }, { ticket_type: 'Regular' }],
  created_at: '2026-10-01T10:00:00+00:00',
  listing: {
    id: 'l1',
    title: 'Afrobeats night',
    location: 'Eko Hotel, Lagos',
    media_urls: ['https://cdn.example/a.jpg'],
    event_date: '2026-10-18T00:00:00',
    event_time: '2026-10-18T18:00:00+00:00',
    event_end_date: null,
    require_dynamic_ticket: false,
  },
  tickets: [{ id: 't1', ticket_type: 'Regular', ticket_index: 1, checked_in_at: null }],
};

const hotel = {
  id: 'h1',
  check_in_date: '2026-10-15',
  check_out_date: '2026-10-17',
  adults: 2,
  children: 0,
  payment_status: 'completed',
  booking_status: 'confirmed',
  checked_in: false,
  checked_in_at: null,
  checked_out_at: null,
  check_in_code: 'AB12CD34',
  created_at: '2026-10-01T10:00:00+00:00',
  hotel: {
    id: 'ho1',
    name: 'Harbour Suites',
    city: 'Lagos',
    state: 'Lagos',
    address: '1 Marina',
    image_urls: null,
    check_in_time: '14:00:00',
    check_out_time: '12:00:00',
  },
  room_type: { id: 'rt1', name: 'Deluxe' },
};

const apartment = {
  id: 'a1',
  check_in_date: '2026-10-15',
  check_out_date: '2026-10-17',
  number_of_nights: 2,
  number_of_guests: 3,
  payment_status: 'paid',
  booking_status: 'confirmed',
  checked_in_at: null,
  checked_out_at: null,
  created_at: '2026-10-01T10:00:00+00:00',
  apartment: {
    id: 'ap1',
    name: 'Lekki Loft',
    city: 'Lagos',
    state: 'Lagos',
    area: 'Lekki',
    address: null,
    image_urls: [],
    check_in_time: '14:00:00',
    check_out_time: '12:00:00',
  },
};

describe('column lists', () => {
  it.each([
    ['event', EVENT_BOOKING_COLUMNS],
    ['hotel', HOTEL_BOOKING_COLUMNS],
    ['apartment', APARTMENT_BOOKING_COLUMNS],
  ])(
    '%s columns read no contact or password fields, and only the total and the refund as money',
    (_k, cols) => {
      expect(cols).toContain(', total_amount,');
      const rest = cols.replace(', total_amount, refund_amount,', ',');
      for (const banned of ['email', 'phone', 'total', 'amount', 'price', 'password']) {
        expect(rest).not.toContain(banned);
      }
    },
  );

  it('total_amount: a number, a numeric string, or null; unreadable is null', () => {
    const total = (v: unknown) => {
      const r = eventBookingRow.safeParse({ ...event, total_amount: v });
      return r.success ? r.data.total_amount : 'failed';
    };
    expect(total(45000)).toBe(45000);
    expect(total('45000.50')).toBe(45000.5);
    expect(total(null)).toBeNull();
    expect(total('abc')).toBeNull();
    expect(total(undefined)).toBeNull();
  });

  it('reads the event end date for multi-day events', () => {
    expect(EVENT_BOOKING_COLUMNS).toContain('event_date, event_end_date, event_time');
  });
});

describe('created_at', () => {
  it('may be null on all three rows (the column is nullable)', () => {
    expect(eventBookingRow.safeParse({ ...event, created_at: null }).success).toBe(true);
    expect(hotelBookingRow.safeParse({ ...hotel, created_at: null }).success).toBe(true);
    expect(apartmentBookingRow.safeParse({ ...apartment, created_at: null }).success).toBe(true);
  });
});

describe('eventBookingRow', () => {
  it('parses a date-only or timestamp event_end_date', () => {
    for (const end of ['2026-10-19', '2026-10-19T00:00:00']) {
      const listingEnd = { ...event.listing, event_end_date: end };
      expect(eventBookingRow.safeParse({ ...event, listing: listingEnd }).success).toBe(true);
    }
  });

  it('parses a full row', () => {
    const r = eventBookingRow.safeParse(event);
    expect(r.success).toBe(true);
    if (r.success) {
      expect(r.data.listing?.title).toBe('Afrobeats night');
      expect(r.data.seat_assignments?.[0]?.seat).toBe('A1');
      expect(r.data.tickets?.[0]?.ticket_index).toBe(1);
    }
  });

  it('parses a hidden listing (null embed) and null tickets', () => {
    expect(eventBookingRow.safeParse({ ...event, listing: null, tickets: null }).success).toBe(
      true,
    );
  });

  it('keeps extra seat fields and accepts a null seat', () => {
    const r = eventBookingRow.safeParse({
      ...event,
      seat_assignments: [{ ticket_type: 'VIP', seat: null, row: 'B' }],
    });
    expect(r.success).toBe(true);
  });

  it('does not fail the row on legacy ticket_details or seat shapes', () => {
    const r = eventBookingRow.safeParse({
      ...event,
      ticket_details: '{"Regular":2}',
      seat_assignments: 'oops',
    });
    expect(r.success).toBe(true);
    if (r.success) {
      expect(r.data.ticket_details).toBeNull();
      expect(r.data.seat_assignments).toBeNull();
    }
  });

  it('rejects a status the DB constraint does not allow', () => {
    expect(eventBookingRow.safeParse({ ...event, status: 'checked_in' }).success).toBe(false);
    expect(eventBookingRow.safeParse({ ...event, payment_status: 'paid' }).success).toBe(false);
  });

  it('rejects a booking_date that is not a calendar date', () => {
    expect(eventBookingRow.safeParse({ ...event, booking_date: '2026-02-30' }).success).toBe(false);
  });

  it('rejects an event_date that does not start with a calendar date', () => {
    const listing = { ...event.listing, event_date: 'soon' };
    expect(eventBookingRow.safeParse({ ...event, listing }).success).toBe(false);
  });
});

describe('hotelBookingRow', () => {
  it('parses a full row', () => {
    expect(hotelBookingRow.safeParse(hotel).success).toBe(true);
  });

  it('parses null embeds and a null booking_status', () => {
    expect(
      hotelBookingRow.safeParse({ ...hotel, hotel: null, room_type: null, booking_status: null })
        .success,
    ).toBe(true);
  });

  it('rejects apartment-only statuses', () => {
    expect(hotelBookingRow.safeParse({ ...hotel, booking_status: 'no_show' }).success).toBe(false);
    expect(hotelBookingRow.safeParse({ ...hotel, payment_status: 'paid' }).success).toBe(false);
  });
});

describe('apartmentBookingRow', () => {
  it('parses a full row', () => {
    expect(apartmentBookingRow.safeParse(apartment).success).toBe(true);
  });

  it('parses a hidden apartment', () => {
    expect(apartmentBookingRow.safeParse({ ...apartment, apartment: null }).success).toBe(true);
  });

  it.each(['pending', 'paid', 'failed', 'refunded', 'partially_refunded'])(
    'accepts payment_status %s',
    (s) => {
      expect(apartmentBookingRow.safeParse({ ...apartment, payment_status: s }).success).toBe(true);
    },
  );

  it('rejects completed as an apartment payment status', () => {
    expect(
      apartmentBookingRow.safeParse({ ...apartment, payment_status: 'completed' }).success,
    ).toBe(false);
  });
});

describe('eventTicket sharing fields', () => {
  const T = '0b6c8a52-7a0e-4d3f-9a55-6a1f7d1a2b3c';
  const KEY = '0123456789abcdef0123456789abcdef';
  const base = { id: T, ticket_type: 'VIP', ticket_index: 1, checked_in_at: null };
  const ok = (print_url: unknown) => eventTicket.safeParse({ ...base, print_url }).success;
  const kept = (print_url: unknown) => eventTicket.parse({ ...base, print_url }).print_url;

  it('the database read adds only holder_id to the columns', () => {
    expect(EVENT_BOOKING_COLUMNS).toContain('ticket_index, checked_in_at, holder_id )');
    expect(EVENT_BOOKING_COLUMNS).not.toContain('print');
  });

  it('accepts the bare printed url, the keyed one, null and absent', () => {
    expect(ok(`https://bookhushly.com/t/${T}`)).toBe(true);
    expect(ok(`https://bookhushly.com/t/${T}?k=${KEY}`)).toBe(true);
    expect(ok(null)).toBe(true);
    expect(eventTicket.safeParse(base).success).toBe(true);
  });

  it.each([
    'https://evil.example/t/0b6c8a52-7a0e-4d3f-9a55-6a1f7d1a2b3c',
    'https://www.bookhushly.com/t/0b6c8a52-7a0e-4d3f-9a55-6a1f7d1a2b3c',
    'http://bookhushly.com/t/0b6c8a52-7a0e-4d3f-9a55-6a1f7d1a2b3c',
    'https://bookhushly.com.evil.example/t/0b6c8a52-7a0e-4d3f-9a55-6a1f7d1a2b3c',
    'https://bookhushly.com/t/not-a-uuid',
    'https://bookhushly.com/t/0b6c8a52-7a0e-4d3f-9a55-6a1f7d1a2b3c?k=0123',
    'https://bookhushly.com/t/0b6c8a52-7a0e-4d3f-9a55-6a1f7d1a2b3c?k=0123456789ABCDEF0123456789ABCDEF',
    'https://bookhushly.com/t/0b6c8a52-7a0e-4d3f-9a55-6a1f7d1a2b3c?k=0123456789abcdef0123456789abcdef&x=1',
    'https://bookhushly.com/t/0b6c8a52-7a0e-4d3f-9a55-6a1f7d1a2b3c?k=0123456789abcdef0123456789abcdef0',
    '',
    42,
  ])('reads %s as no printed url (the bare link), never failing the ticket', (u) => {
    expect(ok(u)).toBe(true);
    expect(kept(u)).toBeNull();
  });
});
