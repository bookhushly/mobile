import { eventBookingSettled, joinLinkAsked, joinUrlOf } from '@/features/customer/domain/joinLink';
import type { EventBookingRow } from '@/features/customer/schemas/bookings';

const TODAY = '2026-10-13';

function row(p: Partial<EventBookingRow> = {}, ...online: [unknown?]): EventBookingRow {
  return {
    id: 'b1',
    status: 'confirmed',
    payment_status: 'completed',
    total_amount: 5000,
    booking_date: '2026-10-01',
    booking_time: null,
    guests: 1,
    ticket_details: null,
    seat_assignments: null,
    created_at: null,
    listing: {
      id: 'l1',
      title: 'Webinar',
      location: null,
      media_urls: null,
      event_date: '2026-10-20T00:00:00',
      event_end_date: null,
      event_time: null,
      require_dynamic_ticket: false,
      is_online: online.length === 0 ? 'true' : online[0],
    },
    tickets: [],
    ...p,
  };
}

// Web PR 272: the link goes only to the booking's current customer, on a paid or confirmed booking.
describe('joinLinkAsked', () => {
  it('my own paid online event, not over: ask', () => {
    expect(joinLinkAsked(row(), false, TODAY)).toBe(true);
    expect(joinLinkAsked(row({}, true), false, TODAY)).toBe(true);
    // Confirmed counts even before the payment status catches up (the web's rule).
    expect(joinLinkAsked(row({ payment_status: 'pending' }), false, TODAY)).toBe(true);
  });

  it('never for an in-person event, or when the listing says nothing', () => {
    expect(joinLinkAsked(row({}, 'false'), false, TODAY)).toBe(false);
    expect(joinLinkAsked(row({}, null), false, TODAY)).toBe(false);
    expect(joinLinkAsked(row({}, undefined), false, TODAY)).toBe(false);
    expect(joinLinkAsked(row({ listing: null }), false, TODAY)).toBe(false);
  });

  it('never for tickets a friend sent (the server gives them no link)', () => {
    expect(joinLinkAsked(row(), true, TODAY)).toBe(false);
  });

  it('never unpaid, cancelled or refunded, or once it is over', () => {
    expect(joinLinkAsked(row({ status: 'pending', payment_status: 'pending' }), false, TODAY)).toBe(
      false,
    );
    expect(joinLinkAsked(row({ status: 'cancelled' }), false, TODAY)).toBe(false);
    expect(joinLinkAsked(row({ payment_status: 'refunded' }), false, TODAY)).toBe(false);
    expect(joinLinkAsked(row(), false, '2026-10-21')).toBe(false);
  });
});

describe('joinUrlOf', () => {
  it('takes the column first, then the old category_data key', () => {
    expect(joinUrlOf({ stream_url: 'https://zoom.us/j/1' })).toBe('https://zoom.us/j/1');
    expect(
      joinUrlOf({ stream_url: null, category_data: { stream_url: 'https://meet.google.com/x' } }),
    ).toBe('https://meet.google.com/x');
    expect(
      joinUrlOf({
        stream_url: 'https://a.test/1',
        category_data: { stream_url: 'https://b.test/2' },
      }),
    ).toBe('https://a.test/1');
  });

  it.each([
    'http://zoom.us/j/1',
    'javascript:alert(1)',
    'zoommtg://zoom.us/join',
    'https://user:pw@evil.test/x',
    'https:// spaced.test',
    'https://',
    '',
    42,
    null,
  ])('ignores anything but a plain https link: %s', (bad) => {
    expect(joinUrlOf({ stream_url: bad })).toBeNull();
  });

  it('is null with no listing (the server stripped it: not for this caller)', () => {
    expect(joinUrlOf(null)).toBeNull();
    expect(joinUrlOf({})).toBeNull();
    expect(joinUrlOf({ category_data: [] })).toBeNull();
  });
});

// Review round 1: web `lib/listings/stream-url.js` eventBookingIsSettled, value by value.
describe('eventBookingSettled', () => {
  it.each(['completed', 'paid', 'success', 'successful', 'PAID'])('paid: %s', (payment_status) => {
    expect(eventBookingSettled({ status: 'pending', payment_status })).toBe(true);
  });

  it.each(['confirmed', 'completed'])('confirmed: %s', (status) => {
    expect(eventBookingSettled({ status, payment_status: 'pending' })).toBe(true);
  });

  it.each(['expired', 'failed', 'void', 'canceled', 'cancelled', 'refunded', 'Cancelled'])(
    'void status beats paid: %s',
    (status) => {
      expect(eventBookingSettled({ status, payment_status: 'completed' })).toBe(false);
    },
  );

  it('a refunded payment is void even when confirmed', () => {
    expect(eventBookingSettled({ status: 'confirmed', payment_status: 'refunded' })).toBe(false);
  });

  it.each([
    ['pending', 'pending'],
    ['pending', 'failed'],
    [null, null],
    ['pending', 'processing'],
  ])('neither paid nor confirmed: %s / %s', (status, payment_status) => {
    expect(eventBookingSettled({ status, payment_status })).toBe(false);
  });
});
