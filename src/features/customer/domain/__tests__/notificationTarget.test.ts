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

  const EV = '0b6f1f4e-2c1a-4f6e-9a39-6f0e7d2b9c11';
  it('a waitlist or follow notification (/services/{id}) opens the event page', () => {
    for (const link of [`/services/${EV}`, `https://bookhushly.com/services/${EV}?ref=n`]) {
      expect(notificationTarget(n({ type: 'system', link }), bookings)).toEqual({
        kind: 'listing',
        listingKind: 'event',
        id: EV,
      });
    }
  });

  it.each(['event_tickets_available', 'new_event_from_organizer'])(
    '%s (web #285): data.listing_id first, else the link',
    (type) => {
      const OTHER = '99999999-2222-4333-8444-555555555555';
      expect(
        notificationTarget(
          n({ type, data: { listing_id: EV }, link: `/services/${OTHER}` }),
          bookings,
        ),
      ).toEqual({ kind: 'listing', listingKind: 'event', id: EV });
      expect(notificationTarget(n({ type, link: `/services/${OTHER}` }), bookings)).toEqual({
        kind: 'listing',
        listingKind: 'event',
        id: OTHER,
      });
      expect(notificationTarget(n({ type, data: { listing_id: 'x' } }), bookings)).toBeNull();
    },
  );

  it('stay pages open their listing too', () => {
    expect(notificationTarget(n({ link: `/services/hotels/${EV}` }), bookings)).toEqual({
      kind: 'listing',
      listingKind: 'hotel',
      id: EV,
    });
    expect(
      notificationTarget(n({ link: `/services/serviced-apartments/${EV}` }), bookings),
    ).toEqual({ kind: 'listing', listingKind: 'apartment', id: EV });
  });

  it.each([
    `/services/${EV}/extra`,
    '/services/hotels',
    '/services/hotels/abc',
    `/services/x/${EV}`,
  ])('%p → nothing (not a listing page the app has)', (link) => {
    expect(notificationTarget(n({ link }), bookings)).toBeNull();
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

describe('review requests and Explore', () => {
  const ID = '11111111-2222-4333-8444-555555555555';
  const ask = (data: Record<string, unknown>) =>
    n({ type: 'review_request', data, link: '/dashboard/customer' });

  it('a review request opens its booking on the review form', () => {
    expect(notificationTarget(ask({ booking_id: 'h1' }), bookings)).toEqual({
      kind: 'booking',
      bookingKind: 'hotel',
      id: 'h1',
      review: true,
    });
  });

  it('before my bookings load, the notification’s own kind opens the booking', () => {
    expect(notificationTarget(ask({ booking_type: 'hotel', booking_id: ID }), null)).toEqual({
      kind: 'booking',
      bookingKind: 'hotel',
      id: ID,
      review: true,
    });
  });

  it('a booking missing from my list (older, or the saved copy) opens by its own kind', () => {
    expect(notificationTarget(ask({ booking_type: 'hotel', booking_id: ID }), [])).toEqual({
      kind: 'booking',
      bookingKind: 'hotel',
      id: ID,
      review: true,
    });
  });

  it('a vendor notification about someone else’s booking opens nothing here', () => {
    const row = n({
      data: { booking_type: 'hotel', booking_id: ID },
      link: '/vendor/dashboard',
    });
    expect(notificationTarget(row, bookings)).toBeNull();
  });

  it.each([
    { booking_id: ID },
    { booking_type: 'yacht', booking_id: ID },
    { booking_type: 'hotel', booking_id: '../x' },
  ])('before my bookings load, %j is not guessed at: the Bookings tab', (data) => {
    expect(notificationTarget(ask(data), null)).toEqual({ kind: 'tab', tab: 'bookings' });
  });

  it('/services opens Explore', () => {
    expect(notificationTarget(n({ type: 'system', link: '/services' }), bookings)).toEqual({
      kind: 'tab',
      tab: 'explore',
    });
  });
});

describe('the wallet', () => {
  it.each(['/dashboard/customer/wallet', 'https://bookhushly.com/dashboard/customer/wallet?x=1'])(
    'opens from %s, whatever booking it names',
    (link) => {
      expect(notificationTarget(n({ link }), bookings)).toEqual({ kind: 'wallet', page: 'home' });
      expect(notificationTarget(n({ link, data: { booking_id: 'zz' } }), null)).toEqual({
        kind: 'wallet',
        page: 'home',
      });
    },
  );
  it('opens its bank account page, and the wallet for a page the app does not have', () => {
    const to = (page: string) =>
      notificationTarget(n({ link: `/dashboard/customer/wallet/${page}` }), bookings);
    expect(to('bank')).toEqual({ kind: 'wallet', page: 'bank' });
    expect(to('something-new')).toEqual({ kind: 'wallet', page: 'home' });
  });
});
