import { waitlistOffered, type StockEvent } from '@/features/customer/domain/discover';
import { followFailure, waitlistFailure } from '@/features/customer/domain/waitlist';

const NOW = Date.parse('2026-10-13T11:00:00Z'); // 12:00 Lagos, Tue 13 Oct

const base: StockEvent = {
  event_date: '2026-10-18T00:00:00',
  event_end_date: null,
  event_time: null,
  active: true,
  availability: 'available',
  ticket_packages: [],
  remaining_tickets: 500,
  total_tickets: 500,
  low_stock_threshold: null,
};
const tier = (remaining: number | null | undefined) => ({ name: 'A', price: 1000, remaining });

describe('waitlistOffered (the web rule: every package at 0, else remaining_tickets 0)', () => {
  it('every package sold out → offered', () => {
    expect(waitlistOffered({ ...base, ticket_packages: [tier(0), tier(0)] }, NOW)).toBe(true);
  });

  it('a missing package count reads as 0, as the web does', () => {
    expect(waitlistOffered({ ...base, ticket_packages: [tier(null), tier(undefined)] }, NOW)).toBe(
      true,
    );
  });

  it('any package with tickets left → not offered', () => {
    expect(waitlistOffered({ ...base, ticket_packages: [tier(0), tier(3)] }, NOW)).toBe(false);
  });

  it('no packages: remaining_tickets 0 of a positive total → offered; tickets left → not', () => {
    expect(waitlistOffered({ ...base, remaining_tickets: 0, total_tickets: 100 }, NOW)).toBe(true);
    expect(waitlistOffered({ ...base, remaining_tickets: 4, total_tickets: 100 }, NOW)).toBe(false);
  });

  it('only when the page also says sold out: no counts kept (0 of 0) or unknown is never offered', () => {
    expect(waitlistOffered({ ...base, remaining_tickets: 0, total_tickets: 0 }, NOW)).toBe(false);
    expect(waitlistOffered({ ...base, remaining_tickets: null, total_tickets: null }, NOW)).toBe(
      false,
    );
  });

  it('a single-tier event follows its one package (the server checks packages first)', () => {
    const single = { name: 'Single Price', price: 1000, is_single_tier: true };
    // The page reads the listing's counts; the server reads the package: both must agree.
    expect(
      waitlistOffered(
        { ...base, ticket_packages: [{ ...single, remaining: 0 }], remaining_tickets: 0 },
        NOW,
      ),
    ).toBe(true);
    expect(
      waitlistOffered(
        { ...base, ticket_packages: [{ ...single, remaining: 5 }], remaining_tickets: 0 },
        NOW,
      ),
    ).toBe(false);
  });

  it('never once the event has started, or when it is not on sale', () => {
    const soldOut = { ...base, ticket_packages: [tier(0)] };
    expect(waitlistOffered({ ...soldOut, event_date: '2026-10-12T00:00:00' }, NOW)).toBe(false);
    expect(waitlistOffered({ ...soldOut, active: false }, NOW)).toBe(false);
    expect(waitlistOffered({ ...soldOut, availability: 'unavailable' }, NOW)).toBe(false);
  });
});

describe('waitlistFailure', () => {
  it('401 asks to sign in', () => {
    expect(waitlistFailure({ kind: 'auth' }, 'join')).toBe('signIn');
    expect(waitlistFailure({ kind: 'auth' }, 'leave')).toBe('signIn');
  });

  it('409 tickets_available on join: tickets are back (not an error)', () => {
    expect(waitlistFailure({ kind: 'conflict', code: 'tickets_available' }, 'join')).toBe(
      'ticketsBack',
    );
  });

  it('404: the event is gone', () => {
    expect(waitlistFailure({ kind: 'notFound', code: 'not_found' }, 'join')).toBe('gone');
    expect(waitlistFailure({ kind: 'notFound' }, 'leave')).toBe('gone');
  });

  it.each([
    { kind: 'network' },
    { kind: 'timeout' },
    { kind: 'rateLimited' },
    { kind: 'rateLimited', retryAfterSec: 5 },
    { kind: 'unavailable', status: 503 },
    { kind: 'unavailable', status: 500, code: 'join_failed' },
    { kind: 'unavailable', status: 500, code: 'leave_failed' },
    { kind: 'unavailable', status: 500, code: 'fetch_failed' },
    { kind: 'conflict', code: 'something_else' },
    { kind: 'validation' },
    { kind: 'unknown', status: 418 },
  ] as const)('%p is never a refusal: try again', (e) => {
    expect(waitlistFailure(e, 'join')).toBe('retry');
    expect(waitlistFailure(e, 'leave')).toBe('retry');
  });
});

describe('a non-transient refusal (400, 403) is said once, never "try again"', () => {
  it.each([
    { kind: 'unknown', status: 400, code: 'bad_request' },
    { kind: 'unknown', status: 400 },
    { kind: 'forbidden' },
    { kind: 'forbidden', code: 'forbidden' },
  ] as const)('%p', (e) => {
    expect(waitlistFailure(e, 'join')).toBe('refused');
    expect(waitlistFailure(e, 'leave')).toBe('refused');
    expect(followFailure(e)).toBe('refused');
  });
});

describe('followFailure', () => {
  it('401 asks to sign in; anything else is a neutral try again', () => {
    expect(followFailure({ kind: 'auth' })).toBe('signIn');
    // The organiser is gone: not something a retry fixes.
    expect(followFailure({ kind: 'notFound', code: 'not_found' })).toBe('refused');
    expect(followFailure({ kind: 'unavailable', status: 500, code: 'follow_failed' })).toBe(
      'retry',
    );
    expect(followFailure({ kind: 'rateLimited' })).toBe('retry');
    expect(followFailure({ kind: 'network' })).toBe('retry');
  });
});
