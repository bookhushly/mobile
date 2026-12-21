import type { MyBooking } from '@/features/customer/domain/myBookings';
import {
  notificationBookingId,
  notificationTarget,
} from '@/features/customer/domain/notificationTarget';
import type { NotificationRow } from '@/features/customer/schemas/notifications';

function n(p: Partial<NotificationRow> = {}): NotificationRow {
  return {
    id: 'n1',
    type: 'booking_confirmed',
    title: 'Booking confirmed',
    message: 'See you there',
    data: null,
    link: null,
    read: false,
    created_at: '2026-10-13T10:00:00Z',
    ...p,
  };
}

function mine(kind: MyBooking['kind'], id: string): MyBooking {
  return {
    kind,
    id,
    title: null,
    place: null,
    start: '2026-10-15',
    end: '2026-10-17',
    time: null,
    status: 'Confirmed',
    tone: 'success',
    paid: true,
    pending: false,
    when: 'upcoming',
    next: '',
    imageUrl: null,
    createdAt: '2026-10-01T00:00:00Z',
  };
}
const bookings = [mine('event', 'e1'), mine('hotel', 'h1')];

describe('notificationTarget', () => {
  it('opens a booking named by data.bookingId with that booking’s kind', () => {
    expect(notificationTarget(n({ data: { bookingId: 'h1' } }), bookings)).toEqual({
      kind: 'booking',
      bookingKind: 'hotel',
      id: 'h1',
    });
  });

  it('accepts data.booking_id too', () => {
    expect(notificationTarget(n({ data: { booking_id: 'e1' } }), bookings)).toEqual({
      kind: 'booking',
      bookingKind: 'event',
      id: 'e1',
    });
  });

  it('falls back to the link when the booking is not in my list', () => {
    expect(
      notificationTarget(
        n({ data: { bookingId: 'zz' }, link: '/dashboard/customer/hotels' }),
        bookings,
      ),
    ).toEqual({ kind: 'tab', tab: 'bookings' });
  });

  it('a ticket_share_received notification opens that request', () => {
    const id = '11111111-2222-4333-8444-555555555555';
    expect(
      notificationTarget(
        n({
          type: 'ticket_share_received',
          data: { ticket_share_id: id, booking_type: 'event', booking_id: 'zz' },
        }),
        bookings,
      ),
    ).toEqual({ kind: 'ticketShare', shareId: id });
  });

  it('ignores a ticket_share_received id that is not a UUID', () => {
    expect(
      notificationTarget(
        n({ type: 'ticket_share_received', data: { ticket_share_id: 'x' } }),
        bookings,
      ),
    ).toBeNull();
  });

  it('a support_reply opens the Nora chat on its conversation', () => {
    const id = '11111111-2222-4333-8444-555555555555';
    expect(
      notificationTarget(
        n({ type: 'support_reply', data: { conversation_id: id }, link: `/help?support=${id}` }),
        [],
      ),
    ).toEqual({ kind: 'support', conversationId: id });
  });

  it('a support_reply without a UUID still opens the chat, on the newest', () => {
    expect(
      notificationTarget(n({ type: 'support_reply', data: { conversation_id: 'nope' } }), []),
    ).toEqual({ kind: 'support', conversationId: null });
  });

  it('ticket_share_accepted opens the booking', () => {
    expect(
      notificationTarget(
        n({ type: 'ticket_share_accepted', data: { booking_type: 'event', booking_id: 'e1' } }),
        bookings,
      ),
    ).toEqual({ kind: 'booking', bookingKind: 'event', id: 'e1' });
  });

  it('ignores a non-string bookingId', () => {
    expect(notificationTarget(n({ data: { bookingId: 7 } }), bookings)).toBeNull();
  });

  it.each(['/dashboard/customer', '/dashboard/customer/events', '/dashboard/customer/hotels?x=1'])(
    '%s → bookings tab',
    (link) => {
      expect(notificationTarget(n({ link }), bookings)).toEqual({ kind: 'tab', tab: 'bookings' });
    },
  );

  it.each([
    '/dashboard/customer/profile',
    '/dashboard/customer/settings',
    '/settings',
    '/settings/notifications',
  ])('%s → account tab', (link) => {
    expect(notificationTarget(n({ link }), bookings)).toEqual({ kind: 'tab', tab: 'account' });
  });

  it('reads an absolute bookhushly.com link by its path', () => {
    expect(
      notificationTarget(n({ link: 'https://bookhushly.com/dashboard/customer/events' }), bookings),
    ).toEqual({ kind: 'tab', tab: 'bookings' });
  });

  it.each([null, '', '/vendor/dashboard', '/services/abc', '/dashboard/customers', 'Ethereum'])(
    '%p → nothing',
    (link) => {
      expect(notificationTarget(n({ link }), bookings)).toBeNull();
    },
  );
});

it('notificationBookingId reads data.bookingId or data.booking_id, else null', () => {
  expect(notificationBookingId(n({ data: { bookingId: 'b1' } }))).toBe('b1');
  expect(notificationBookingId(n({ data: { booking_id: 'b2' } }))).toBe('b2');
  expect(notificationBookingId(n({ data: { bookingId: '' } }))).toBeNull();
  expect(notificationBookingId(n())).toBeNull();
});
