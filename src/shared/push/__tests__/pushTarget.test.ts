import { claimFromTask, eventIdOf, isClaimPush, pushTarget } from '@/shared/push/pushTarget';

const UUID = '11111111-2222-4333-8444-555555555555';

describe('pushTarget (web lib/push/dispatch.js data)', () => {
  it('a customer’s booking push opens that booking, only when both fields came', () => {
    expect(
      pushTarget(
        { type: 'booking_confirmed', booking_type: 'hotel', booking_id: UUID },
        'customer',
      ),
    ).toEqual({ kind: 'booking', bookingKind: 'hotel', id: UUID });
    expect(pushTarget({ type: 'x', booking_id: UUID }, 'customer')).toEqual({ kind: 'inbox' });
    expect(pushTarget({ type: 'x', booking_type: 'yacht', booking_id: UUID }, 'customer')).toEqual({
      kind: 'inbox',
    });
  });
  it.each(['event_tickets_available', 'new_event_from_organizer'])(
    '%s (web #285) opens the event: listing_id first, else the /services/{id} link',
    (type) => {
      const OTHER = '99999999-2222-4333-8444-555555555555';
      expect(
        pushTarget({ type, listing_id: UUID, link: `/services/${OTHER}` }, 'customer'),
      ).toEqual({ kind: 'event', id: UUID });
      expect(pushTarget({ type, link: `/services/${OTHER}` }, 'customer')).toEqual({
        kind: 'event',
        id: OTHER,
      });
      expect(pushTarget({ type, listing_id: 'nope', link: '/services/nope' }, 'customer')).toEqual({
        kind: 'inbox',
      });
      // Only a customer opens listings.
      expect(pushTarget({ type, listing_id: UUID }, 'vendor')).toBeNull();
    },
  );

  it('a wallet link opens the wallet, before the booking it may name, and only for a customer', () => {
    const link = '/dashboard/customer/wallet';
    expect(pushTarget({ link }, 'customer')).toEqual({ kind: 'wallet', page: 'home' });
    expect(
      pushTarget({ link: `${link}/bank`, booking_type: 'hotel', booking_id: UUID }, 'customer'),
    ).toEqual({ kind: 'wallet', page: 'bank' });
    expect(pushTarget({ link: `https://bookhushly.com${link}/x9` }, 'customer')).toEqual({
      kind: 'wallet',
      page: 'home',
    });
    expect(pushTarget({ link: '/dashboard/customer/wallets' }, 'customer')).toEqual({
      kind: 'inbox',
    });
    expect(pushTarget({ link }, 'vendor')).toBeNull();
  });

  it('eventIdOf reads a path or an absolute URL, never another page', () => {
    expect(eventIdOf(null, `https://bookhushly.com/services/${UUID}?x=1`)).toBe(UUID);
    expect(eventIdOf(undefined, `/services/${UUID}/`)).toBe(UUID);
    expect(eventIdOf(null, `/services/hotels/${UUID}`)).toBeNull();
    expect(eventIdOf(null, `/elsewhere/${UUID}`)).toBeNull();
    expect(eventIdOf(42, null)).toBeNull();
  });

  it('a review request opens its booking on the review form', () => {
    expect(
      pushTarget({ type: 'review_request', booking_type: 'hotel', booking_id: UUID }, 'customer'),
    ).toEqual({ kind: 'booking', bookingKind: 'hotel', id: UUID, review: true });
  });

  it('a "browse what is new" push (/services) opens Explore, not a listing link', () => {
    expect(pushTarget({ type: 'system', link: '/services' }, 'customer')).toEqual({
      kind: 'explore',
    });
    expect(pushTarget({ type: 'system', link: `/services/${UUID}` }, 'customer')).toEqual({
      kind: 'inbox',
    });
    expect(pushTarget({ type: 'system', link: '/services' }, 'vendor')).toBeNull();
  });

  it('an unknown type still opens the inbox', () => {
    expect(pushTarget({ type: 'something_new', listing_id: UUID }, 'customer')).toEqual({
      kind: 'inbox',
    });
  });

  it('a ticket_share_received push opens Bookings on that request', () => {
    expect(
      pushTarget(
        {
          type: 'ticket_share_received',
          ticket_share_id: UUID,
          booking_type: 'event',
          booking_id: UUID,
        },
        'customer',
      ),
    ).toEqual({ kind: 'ticketShare', shareId: UUID });
  });
  it('ticket_share_accepted and _declined open the booking', () => {
    for (const type of ['ticket_share_accepted', 'ticket_share_declined']) {
      expect(
        pushTarget(
          { type, ticket_share_id: UUID, booking_type: 'event', booking_id: UUID },
          'customer',
        ),
      ).toEqual({ kind: 'booking', bookingKind: 'event', id: UUID });
    }
  });
  it('ignores a ticket_share push whose id is not a UUID', () => {
    expect(
      pushTarget({ type: 'ticket_share_received', ticket_share_id: 'nope' }, 'customer'),
    ).toEqual({ kind: 'inbox' });
    expect(pushTarget({ type: 'ticket_share_received' }, 'customer')).toEqual({ kind: 'inbox' });
  });
  it('a support_reply opens the Nora chat on its conversation', () => {
    expect(
      pushTarget(
        { type: 'support_reply', category: 'message', link: '/help', conversation_id: UUID },
        'customer',
      ),
    ).toEqual({ kind: 'support', conversationId: UUID });
  });
  it('a support_reply with no usable conversation id still opens the chat, on the newest', () => {
    expect(pushTarget({ type: 'support_reply', conversation_id: 'x,eq.y' }, 'customer')).toEqual({
      kind: 'support',
      conversationId: null,
    });
    expect(pushTarget({ type: 'support_reply' }, 'customer')).toEqual({
      kind: 'support',
      conversationId: null,
    });
  });
  it('a support_reply opens nothing outside customer mode', () => {
    expect(pushTarget({ type: 'support_reply', conversation_id: UUID }, 'vendor')).toBeNull();
    expect(pushTarget({ type: 'support_reply', conversation_id: UUID }, 'gate')).toBeNull();
  });
  it('a customer’s request push opens the request, or the one quote it names', () => {
    expect(
      pushTarget({ type: 'new_offer', requestType: 'car_rental', requestId: UUID }, 'customer'),
    ).toEqual({ kind: 'request', requestType: 'car_rental', id: UUID, offerId: null });
    expect(
      pushTarget(
        { type: 'new_offer', requestType: 'security', requestId: UUID, offerId: UUID },
        'customer',
      ),
    ).toEqual({ kind: 'request', requestType: 'security', id: UUID, offerId: UUID });
  });
  it('a vendor’s request push opens the request in vendor mode', () => {
    expect(
      pushTarget(
        { type: 'new_request_available', requestType: 'logistics', requestId: UUID },
        'vendor',
      ),
    ).toEqual({ kind: 'vendorRequest', id: UUID });
    expect(pushTarget({ type: 'payout' }, 'vendor')).toBeNull();
  });
  it('anything else opens a customer’s notifications; staff modes open nothing', () => {
    expect(pushTarget({ type: 'promo', link: '/x' }, 'customer')).toEqual({ kind: 'inbox' });
    expect(
      pushTarget({ type: 'x', requestType: 'car_rental', requestId: UUID }, 'gate'),
    ).toBeNull();
  });
  it('never routes on an id that isn’t a UUID, or on a bad payload', () => {
    expect(
      pushTarget({ type: 'x', booking_type: 'hotel', booking_id: '../x' }, 'customer'),
    ).toEqual({ kind: 'inbox' });
    expect(pushTarget(null, 'customer')).toEqual({ kind: 'inbox' });
    expect(pushTarget('nope', 'vendor')).toBeNull();
  });
  it('the silent claim push opens nothing', () => {
    expect(pushTarget({ type: 'push_token_claim', nonce: 'n' }, 'customer')).toBeNull();
    expect(isClaimPush({ type: 'push_token_claim', nonce: 'n1' })).toBe('n1');
    expect(isClaimPush({ type: 'push_token_claim' })).toBeNull();
    expect(isClaimPush({ type: 'booking' })).toBeNull();
  });
});

describe('claimFromTask (a background push handed to the task)', () => {
  it('reads the nonce from the JSON data string', () => {
    expect(
      claimFromTask({ data: { dataString: '{"type":"push_token_claim","nonce":"n9"}' } }),
    ).toBe('n9');
  });
  it('reads it from a plain data object too', () => {
    expect(claimFromTask({ data: { type: 'push_token_claim', nonce: 'n8' } })).toBe('n8');
  });
  it('reads it from a tapped notification', () => {
    expect(
      claimFromTask({
        actionIdentifier: 'expo.modules.notifications.actions.DEFAULT',
        notification: { request: { content: { data: { type: 'push_token_claim', nonce: 'n7' } } } },
      }),
    ).toBe('n7');
  });
  it('anything else, or unreadable JSON, is no claim', () => {
    expect(claimFromTask({ data: { dataString: '{not json' } })).toBeNull();
    expect(claimFromTask({ data: { type: 'booking' } })).toBeNull();
    expect(claimFromTask(undefined)).toBeNull();
  });
});
