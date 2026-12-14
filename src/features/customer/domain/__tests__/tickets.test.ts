import {
  admittedLine,
  canShowTickets,
  liveOnly,
  ownTickets,
  staticTicketUrl,
  ticketMeta,
  ticketsOf,
} from '@/features/customer/domain/tickets';
import type { TicketShare } from '@/features/customer/schemas/ticketShares';
import type { EventBookingRow } from '@/features/customer/schemas/bookings';
import type { IsoDate } from '@/shared/lib/lagosDay';

function ev(p: Partial<EventBookingRow> = {}): EventBookingRow {
  return {
    id: 'e1',
    status: 'confirmed',
    payment_status: 'completed',
    total_amount: 45000,
    booking_date: '2026-10-18',
    booking_time: null,
    guests: 3,
    ticket_details: null,
    seat_assignments: [{ seat: 'A1' }, { seat: null }, { seat: 'A3' }],
    created_at: '2026-10-01T10:00:00Z',
    listing: {
      id: 'l1',
      title: 'Afrobeats night',
      location: 'Lagos',
      media_urls: null,
      event_date: '2026-10-18T00:00:00',
      event_time: null,
      event_end_date: null,
      require_dynamic_ticket: false,
    },
    tickets: [
      { id: 't3', ticket_type: 'VIP', ticket_index: 3, checked_in_at: null },
      { id: 't1', ticket_type: 'Regular', ticket_index: 1, checked_in_at: '2026-10-18T18:42:00Z' },
      { id: 't2', ticket_type: 'Regular', ticket_index: 2, checked_in_at: null },
    ],
    ...p,
  };
}

describe('ticketsOf', () => {
  it('sorts by ticket_index and reads the seat at index-1', () => {
    expect(ticketsOf(ev())).toEqual([
      {
        id: 't1',
        index: 1,
        total: 3,
        type: 'Regular',
        seat: 'A1',
        admittedAt: '2026-10-18T18:42:00Z',
        printUrl: 'https://bookhushly.com/t/t1',
        away: null,
      },
      {
        id: 't2',
        index: 2,
        total: 3,
        type: 'Regular',
        seat: null,
        admittedAt: null,
        printUrl: 'https://bookhushly.com/t/t2',
        away: null,
      },
      {
        id: 't3',
        index: 3,
        total: 3,
        type: 'VIP',
        seat: 'A3',
        admittedAt: null,
        printUrl: 'https://bookhushly.com/t/t3',
        away: null,
      },
    ]);
  });

  it('has no seats without seat_assignments, and no tickets without rows', () => {
    expect(ticketsOf(ev({ seat_assignments: null })).map((t) => t.seat)).toEqual([
      null,
      null,
      null,
    ]);
    expect(ticketsOf(ev({ tickets: null }))).toEqual([]);
  });

  it('treats an empty seat string as no seat', () => {
    expect(ticketsOf(ev({ seat_assignments: [{ seat: '' }] }))[0]?.seat).toBeNull();
  });
});

const KEYED =
  'https://bookhushly.com/t/0b6c8a52-7a0e-4d3f-9a55-6a1f7d1a2b3c?k=0123456789abcdef0123456789abcdef';

function pendingShare(p: Partial<TicketShare> = {}): TicketShare {
  return {
    id: 's1',
    ticketId: 't2',
    bookingId: 'e1',
    status: 'pending',
    createdAt: '2026-10-10T10:00:00Z',
    decidedAt: null,
    toEmail: 'pal@x.com',
    fromName: null,
    ticket: { type: 'Regular', index: 2, seat: null },
    event: {
      id: 'l1',
      title: 'Afrobeats night',
      eventDate: '2026-10-18T00:00:00',
      location: 'Lagos',
    },
    ...p,
  };
}

describe('ticketsOf: sharing', () => {
  const withTickets = (over: Record<string, Record<string, unknown>>) => {
    const base = ev().tickets ?? [];
    return ev({ tickets: base.map((t) => ({ ...t, ...(over[t.id] ?? {}) })) });
  };
  const by = (views: ReturnType<typeof ticketsOf>) =>
    Object.fromEntries(views.map((v) => [v.id, v]));

  it('marks pending and sent from the server fields', () => {
    const v = by(
      ticketsOf(
        withTickets({
          t1: { holder: 'other', shared_to: 'friend@x.com' },
          t2: { holder: 'me', pending_to: 'pal@x.com' },
        }),
      ),
    );
    expect(v.t1?.away).toEqual({ to: 'friend@x.com', state: 'sent' });
    expect(v.t2?.away).toEqual({ to: 'pal@x.com', state: 'pending' });
    expect(v.t3?.away).toBeNull();
  });

  it('a ticket held by someone else is sent even when the email is unknown', () => {
    const v = by(ticketsOf(withTickets({ t1: { holder: 'other' } })));
    expect(v.t1?.away).toEqual({ to: '', state: 'sent' });
  });

  it('a database row takes pending from the outgoing shares, accepted ones only mark sent', () => {
    const v = by(
      ticketsOf(withTickets({ t1: { holder: 'other' } }), [
        pendingShare(),
        pendingShare({ id: 's2', ticketId: 't1', status: 'accepted', toEmail: 'friend@x.com' }),
        pendingShare({ id: 's3', ticketId: 't3', status: 'declined' }),
      ]),
    );
    expect(v.t2?.away).toEqual({ to: 'pal@x.com', state: 'pending' });
    expect(v.t1?.away).toEqual({ to: 'friend@x.com', state: 'sent' });
    expect(v.t3?.away).toBeNull();
  });

  it('the server fields win over the outgoing shares', () => {
    const v = by(ticketsOf(withTickets({ t2: { pending_to: 'real@x.com' } }), [pendingShare()]));
    expect(v.t2?.away).toEqual({ to: 'real@x.com', state: 'pending' });
  });

  it('uses print_url when present and the bare url when not', () => {
    const v = by(ticketsOf(withTickets({ t1: { print_url: KEYED } })));
    expect(v.t1?.printUrl).toBe(KEYED);
    expect(v.t2?.printUrl).toBe('https://bookhushly.com/t/t2');
  });

  it('a received ticket carries its own seat', () => {
    const v = by(ticketsOf(withTickets({ t2: { seat: 'B7' } })));
    expect(v.t2?.seat).toBe('B7');
  });
});

describe('ownTickets', () => {
  it('drops sent tickets and keeps pending ones', () => {
    const rows = ev({
      tickets: (ev().tickets ?? []).map((t) =>
        t.id === 't1'
          ? { ...t, holder: 'other' as const, shared_to: 'f@x.com' }
          : t.id === 't2'
            ? { ...t, pending_to: 'p@x.com' }
            : t,
      ),
    });
    expect(ownTickets(ticketsOf(rows)).map((t) => t.id)).toEqual(['t2', 't3']);
  });
});

describe('canShowTickets', () => {
  it('shows paid, confirmed bookings that have ticket rows', () => {
    expect(canShowTickets(ev())).toBe('show');
  });

  it('says issuing when paid and confirmed but no rows yet', () => {
    expect(canShowTickets(ev({ tickets: [] }))).toBe('issuing');
    expect(canShowTickets(ev({ tickets: null }))).toBe('issuing');
  });

  it.each([[{ status: 'pending' as const }], [{ status: null }]])(
    'says issuing while a paid booking is still processing (%o)',
    (p) => {
      expect(canShowTickets(ev({ ...p, tickets: [] }))).toBe('issuing');
      expect(canShowTickets(ev(p))).toBe('issuing');
    },
  );

  it('shows nothing for an unpaid pending booking', () => {
    expect(canShowTickets(ev({ status: 'pending', payment_status: 'pending' }))).toBe('none');
  });

  it.each([
    [{ status: 'cancelled' as const }],
    [{ status: 'completed' as const }],
    [{ payment_status: 'pending' as const }],
    [{ payment_status: 'refunded' as const }],
  ])('shows nothing for %o', (p) => {
    expect(canShowTickets(ev(p))).toBe('none');
    expect(canShowTickets(ev({ ...p, tickets: [] }))).toBe('none');
  });
});

describe('staticTicketUrl', () => {
  it('is the apex printed-ticket link', () => {
    expect(staticTicketUrl('abc-123')).toBe('https://bookhushly.com/t/abc-123');
  });
});

describe('liveOnly', () => {
  it('follows require_dynamic_ticket', () => {
    expect(liveOnly(ev())).toBe(false);
    const l = ev().listing;
    if (l === null) throw new Error('fixture');
    expect(liveOnly(ev({ listing: { ...l, require_dynamic_ticket: true } }))).toBe(true);
  });

  it('is true when the listing is hidden or the flag is unknown (never vouch for a static code)', () => {
    expect(liveOnly(ev({ listing: null }))).toBe(true);
    const l = ev().listing;
    if (l === null) throw new Error('fixture');
    expect(liveOnly(ev({ listing: { ...l, require_dynamic_ticket: null } }))).toBe(true);
  });
});

describe('admittedLine (one wording for the list and the viewer)', () => {
  const today = '2026-10-13' as IsoDate;
  it('today: "Admitted at 7:42 pm"', () => {
    expect(admittedLine('2026-10-13T18:42:00Z', today)).toBe('Admitted at 7:42 pm');
  });
  it('another day: "Admitted on Sat 10 Oct at 7:42 pm"', () => {
    expect(admittedLine('2026-10-10T18:42:00Z', today)).toBe('Admitted on Sat 10 Oct at 7:42 pm');
  });
  it('no or unreadable time: "Admitted"', () => {
    expect(admittedLine(null, today)).toBe('Admitted');
    expect(admittedLine('nope', today)).toBe('Admitted');
  });
});

describe('ticketMeta', () => {
  const t = {
    id: 't',
    index: 2,
    total: 3,
    type: 'VIP',
    seat: null,
    admittedAt: null,
    printUrl: 'https://bookhushly.com/t/t',
    away: null,
  };
  it('leads with the holder, then the ticket, type and seat', () => {
    expect(ticketMeta(t, 'Ada Obi')).toBe('Ada Obi · Ticket 2 of 3 · VIP');
    expect(ticketMeta({ ...t, seat: 'A12' }, 'Ada Obi')).toBe(
      'Ada Obi · Ticket 2 of 3 · VIP · Seat A12',
    );
  });
  it('no name (offline, blank): starts with the ticket', () => {
    expect(ticketMeta(t, null)).toBe('Ticket 2 of 3 · VIP');
    expect(ticketMeta(t, '  ')).toBe('Ticket 2 of 3 · VIP');
  });
});
