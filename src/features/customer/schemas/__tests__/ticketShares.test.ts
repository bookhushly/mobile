import { respondBody, sharesBody } from '@/features/customer/schemas/ticketShares';

describe('respondBody', () => {
  it('an accept carries the ticket and booking', () => {
    expect(respondBody.parse({ status: 'accepted', ticket_id: 't1', booking_id: 'b1' })).toEqual({
      status: 'accepted',
      ticketId: 't1',
      bookingId: 'b1',
    });
  });

  it('an accept whose booking the server couldn’t read back is still an accept', () => {
    expect(respondBody.parse({ status: 'accepted', ticket_id: 't1', booking_id: null })).toEqual({
      status: 'accepted',
      ticketId: 't1',
    });
  });

  it('a decline', () => {
    expect(respondBody.parse({ status: 'declined' })).toEqual({ status: 'declined' });
  });
});

describe('sharesBody', () => {
  const row = {
    id: 's1',
    ticket_id: 't1',
    booking_id: 'b1',
    status: 'pending',
    created_at: '2026-12-22T10:00:00Z',
    decided_at: null,
    from_name: 'Ada',
    ticket: { ticket_type: 'VIP', ticket_index: 1, seat: null },
    event: { id: 'l1', title: 'Night', event_date: null, location: null },
  };

  it('drops only a row the server couldn’t join (it marks those expired), keeping the rest', () => {
    const orphan = {
      ...row,
      id: 's2',
      status: 'expired',
      booking_id: null,
      ticket: { ticket_type: null, ticket_index: null, seat: null },
      event: null,
    };
    const out = sharesBody.parse({ shares: [row, orphan] });
    expect(out.map((s) => s.id)).toEqual(['s1']);
  });
});
