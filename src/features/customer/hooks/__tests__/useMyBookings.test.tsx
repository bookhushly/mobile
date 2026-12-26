import { onlineManager } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';

import { customerDb } from '@/features/customer/api/customerDb';
import { fetchMyBookings } from '@/features/customer/api/myBookingsApi';
import { customerKeys } from '@/features/customer/hooks/customerKeys';
import { useBooking } from '@/features/customer/hooks/useBooking';
import { keepSaved, useMyBookings } from '@/features/customer/hooks/useMyBookings';
import { wallet, type Wallet, type WalletEntry } from '@/features/customer/offline/wallet';
import type { EventBookingRow } from '@/features/customer/schemas/bookings';
import { ok } from '@/shared/lib/result';

import { ap, ev, ho, makeQueryClient, NOON, TODAY, USER, wrapper } from './customerTestUtils';

let mockNow = 0;
jest.mock('@/shared/api/instance', () => ({ api: {}, clock: { serverNow: () => mockNow } }));
let mockFocused = true;
let mockSessionUser: string | null = 'u1';
jest.mock('expo-router', () => ({ useIsFocused: () => mockFocused }));
jest.mock('@/shared/supabase/client', () => ({
  supabase: {
    auth: {
      getSession: () =>
        Promise.resolve({
          data: { session: mockSessionUser === null ? null : { user: { id: mockSessionUser } } },
        }),
    },
  },
}));
jest.mock('@/features/customer/offline/wallet', () => ({
  wallet: { save: jest.fn(), load: jest.fn(), generation: jest.fn() },
}));
jest.mock('@/features/customer/api/myBookingsApi', () => ({ fetchMyBookings: jest.fn() }));
jest.mock('@/features/customer/api/customerDb', () => ({
  customerDb: {
    events: jest.fn(),
    hotels: jest.fn(),
    apartments: jest.fn(),
    event: jest.fn(),
    hotel: jest.fn(),
    apartment: jest.fn(),
  },
}));

// Spies, not jest.mocked(obj.method): referencing a method unbound trips the lint rule.
type Db = typeof customerDb;
let db: {
  events: jest.SpiedFunction<Db['events']>;
  hotels: jest.SpiedFunction<Db['hotels']>;
  apartments: jest.SpiedFunction<Db['apartments']>;
  event: jest.SpiedFunction<Db['event']>;
  hotel: jest.SpiedFunction<Db['hotel']>;
};
const mockMine = jest.mocked(fetchMyBookings);
let save: jest.SpiedFunction<typeof wallet.save>;
let load: jest.SpiedFunction<typeof wallet.load>;
let mockGen = 0;
let firstGen = 0;
const NETWORK = { ok: false as const, error: { kind: 'network' as const } };

function entry(p: Partial<WalletEntry>): WalletEntry {
  return {
    kind: 'hotel',
    id: 'h1',
    title: 'Harbour Suites',
    place: 'Ikeja, Lagos',
    start: '2026-10-14',
    end: '2026-10-16',
    time: '14:00',
    status: 'Confirmed',
    tone: 'success',
    paid: true,
    pending: false,
    when: 'upcoming',
    next: 'Check-in 14 Oct from 2:00 pm',
    imageUrl: null,
    createdAt: '2026-10-01T10:00:00+00:00',
    ...p,
  };
}

beforeEach(() => {
  jest.clearAllMocks();
  mockNow = NOON;
  mockFocused = true;
  mockSessionUser = USER;
  save = jest.spyOn(wallet, 'save').mockResolvedValue(undefined);
  load = jest.spyOn(wallet, 'load').mockResolvedValue(null);
  mockGen += 10;
  firstGen = mockGen;
  mockMine.mockResolvedValue(ok({ events: [], hotels: [], apartments: [], received_tickets: [] }));
  jest.spyOn(wallet, 'generation').mockImplementation(() => mockGen);
  db = {
    events: jest.spyOn(customerDb, 'events').mockResolvedValue(ok([ev()])),
    hotels: jest.spyOn(customerDb, 'hotels').mockResolvedValue(ok([ho()])),
    apartments: jest.spyOn(customerDb, 'apartments').mockResolvedValue(ok([ap()])),
    event: jest.spyOn(customerDb, 'event'),
    hotel: jest.spyOn(customerDb, 'hotel'),
  };
});

// Saves run in the background, so under load an earlier load's save can land in a later test. Each
// load is stamped with the wallet generation it started in: only this test's saves count.
function ownSaves() {
  return save.mock.calls.filter((c) => Number(c[3]) >= firstGen);
}

async function run() {
  const qc = makeQueryClient();
  const hook = await renderHook(() => useMyBookings(USER), { wrapper: wrapper(qc) });
  await waitFor(() => {
    expect(hook.result.current.loading).toBe(false);
  });
  return {
    result: hook.result,
    qc,
    done: async () => {
      await hook.unmount();
      qc.clear();
    },
  };
}

it('loads the three lists, splits them for Lagos today and saves the wallet', async () => {
  const { result, done } = await run();
  expect(db.events).toHaveBeenCalledWith(USER);
  expect(result.current.error).toBe(false);
  expect(result.current.saved).toBeNull();
  expect(result.current.rows?.events).toHaveLength(1);
  expect(result.current.bookings?.today.map((b) => b.id)).toEqual(['h1']);
  expect(result.current.bookings?.upcoming.map((b) => b.id)).toEqual(['e1']);
  expect(result.current.bookings?.past.map((b) => b.id)).toEqual(['a1']);

  await waitFor(() => {
    expect(ownSaves()).toHaveLength(1);
  });
  const [user, entries, now] = ownSaves()[0] ?? [];
  expect(user).toBe(USER);
  expect(now).toBe(NOON);
  const event = entries?.find((e) => e.id === 'e1');
  expect(event?.tickets?.map((t) => t.id)).toEqual(['t1']);
  expect(event?.liveOnly).toBe(true);
  expect(entries?.find((e) => e.id === 'h1')?.checkInCode).toBe('AB12CD34');
  await done();
});

it('keeps tickets and check-in codes out of the wallet unless they may be shown', async () => {
  db.events.mockResolvedValue(ok([ev({ payment_status: 'pending', status: 'pending' })]));
  db.hotels.mockResolvedValue(ok([ho({ payment_status: 'pending' })]));
  const { done } = await run();
  await waitFor(() => {
    expect(ownSaves()).not.toHaveLength(0);
  });
  const entries = ownSaves()[0]?.[1] ?? [];
  const event = entries.find((e) => e.id === 'e1');
  expect(event).toBeDefined();
  expect(event).not.toHaveProperty('tickets');
  expect(entries.find((e) => e.id === 'h1')).not.toHaveProperty('checkInCode');
  await done();
});

it('re-dates the lists when a later fetch settles on a new Lagos day', async () => {
  const qc = makeQueryClient();
  const hook = await renderHook(() => useMyBookings(USER), { wrapper: wrapper(qc) });
  await waitFor(() => {
    expect(hook.result.current.loading).toBe(false);
  });
  expect(hook.result.current.bookings?.today.map((b) => b.id)).toEqual(['h1']);
  // Two days on, the stay (check-out 15 Oct) has gone.
  mockNow = NOON + 3 * 86_400_000;
  await act(async () => {
    await hook.result.current.refetch();
  });
  await waitFor(() => {
    expect(hook.result.current.bookings?.today).toEqual([]);
  });
  expect(hook.result.current.bookings?.past.map((b) => b.id)).toContain('h1');
  await hook.unmount();
  qc.clear();
});

it('saves under the wallet generation from when the fetch started', async () => {
  // A wipe (sign-out) lands while the lists are loading.
  db.events.mockImplementation(() => {
    mockGen += 1;
    return Promise.resolve(ok([ev()]));
  });
  const { done } = await run();
  await waitFor(() => {
    expect(ownSaves()).toHaveLength(1);
  });
  expect(ownSaves()[0]?.[3]).toBe(mockGen - 1);
  await done();
});

it('never saves the wallet once another account (or none) is signed in', async () => {
  mockSessionUser = null;
  const { result, done } = await run();
  expect(result.current.bookings?.today).toHaveLength(1);
  await act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));
  expect(ownSaves()).toHaveLength(0);
  await done();
});

it('shows the wallet when the device is offline (the fetch is paused, never failed)', async () => {
  load.mockResolvedValue({
    userId: USER,
    savedAt: NOON,
    entries: [entry({ id: 'h2', start: '2026-10-18', end: '2026-10-19' })],
  });
  onlineManager.setOnline(false);
  try {
    const { result, done } = await run();
    expect(db.events).not.toHaveBeenCalled();
    expect(result.current.saved).toEqual({ savedAt: NOON });
    expect(result.current.bookings?.upcoming.map((b) => b.id)).toEqual(['h2']);
    expect(result.current.error).toBe(false);
    await done();
  } finally {
    onlineManager.setOnline(true);
  }
});

it('keeps the wallet on screen while the fetch resumes on reconnect', async () => {
  load.mockResolvedValue({
    userId: USER,
    savedAt: NOON,
    entries: [entry({ id: 'h2', start: '2026-10-18', end: '2026-10-19' })],
  });
  let resolveEvents: (v: Awaited<ReturnType<typeof customerDb.events>>) => void = () => undefined;
  db.events.mockReturnValue(new Promise((r) => (resolveEvents = r)));
  onlineManager.setOnline(false);
  try {
    const { result, done } = await run();
    expect(result.current.saved).toEqual({ savedAt: NOON });
    // Back online: the paused fetch resumes and hangs on a slow link.
    await act(() => {
      onlineManager.setOnline(true);
    });
    await waitFor(() => {
      expect(db.events).toHaveBeenCalled();
    });
    // Let the resumed fetch's state reach the hook.
    await act(() => new Promise<void>((resolve) => setTimeout(resolve, 20)));
    expect(result.current.loading).toBe(false);
    expect(result.current.saved).toEqual({ savedAt: NOON });
    expect(result.current.bookings?.upcoming.map((b) => b.id)).toEqual(['h2']);
    // Real data replaces the wallet.
    await act(async () => {
      resolveEvents(ok([ev()]));
      await Promise.resolve();
    });
    await waitFor(() => {
      expect(result.current.saved).toBeNull();
    });
    expect(result.current.rows?.events).toHaveLength(1);
    await done();
  } finally {
    onlineManager.setOnline(true);
  }
});

it('a failed refetch keeps the fresh lists on screen, not the wallet', async () => {
  const { result, done } = await run();
  db.events.mockResolvedValue(NETWORK);
  await act(async () => {
    await result.current.refetch();
  });
  expect(result.current.rows?.events).toHaveLength(1);
  expect(result.current.saved).toBeNull();
  expect(result.current.error).toBe(false);
  expect(load).not.toHaveBeenCalled();
  await done();
});

it('refetches stale data when the screen regains focus', async () => {
  const qc = makeQueryClient();
  const hook = await renderHook(() => useMyBookings(USER), { wrapper: wrapper(qc) });
  await waitFor(() => {
    expect(hook.result.current.loading).toBe(false);
  });
  expect(db.events).toHaveBeenCalledTimes(1);
  mockFocused = false;
  await hook.rerender(undefined);
  expect(db.events).toHaveBeenCalledTimes(1);
  mockFocused = true;
  await hook.rerender(undefined);
  await waitFor(() => {
    expect(db.events).toHaveBeenCalledTimes(2);
  });
  await hook.unmount();
  qc.clear();
});

it('ignores a wallet that fails to save', async () => {
  save.mockRejectedValue(new Error('disk full'));
  const { result, done } = await run();
  expect(result.current.error).toBe(false);
  expect(result.current.bookings?.today).toHaveLength(1);
  await done();
});

it('shows the saved wallet, re-dated for today, when the load fails', async () => {
  db.hotels.mockResolvedValue(NETWORK);
  const saved: Wallet = {
    userId: USER,
    savedAt: NOON - 86_400_000,
    entries: [
      // Saved yesterday as upcoming; it starts today.
      entry({ id: 'h1', start: TODAY, end: '2026-10-15' }),
      entry({ id: 'h2', start: '2026-10-18', end: '2026-10-19' }),
      // Ended yesterday: never shown from the wallet.
      entry({ id: 'h3', start: '2026-10-10', end: '2026-10-12', when: 'today' }),
    ],
  };
  load.mockResolvedValue(saved);
  const { result, done } = await run();
  // Any failed table fails the load: no partial list from the other two.
  expect(result.current.rows).toBeNull();
  expect(ownSaves()).toHaveLength(0);
  expect(load).toHaveBeenCalledWith(USER);
  expect(result.current.error).toBe(false);
  expect(result.current.saved).toEqual({ savedAt: saved.savedAt });
  expect(result.current.bookings?.today.map((b) => b.id)).toEqual(['h1']);
  expect(result.current.bookings?.today[0]?.when).toBe('today');
  expect(result.current.bookings?.upcoming.map((b) => b.id)).toEqual(['h2']);
  expect(result.current.bookings?.past).toEqual([]);
  await done();
});

it('is an error when the load fails and there is no wallet', async () => {
  db.events.mockResolvedValue(NETWORK);
  const { result, done } = await run();
  expect(result.current.error).toBe(true);
  expect(result.current.bookings).toBeNull();
  expect(result.current.saved).toBeNull();
  await done();
});

it('treats an unreadable wallet as no wallet', async () => {
  db.events.mockResolvedValue(NETWORK);
  load.mockRejectedValue(new Error('keychain'));
  const { result, done } = await run();
  expect(result.current.error).toBe(true);
  await done();
});

describe('useBooking', () => {
  async function runOne(kind: 'event' | 'hotel', id: string) {
    const qc = makeQueryClient();
    const hook = await renderHook(() => useBooking(USER, kind, id), { wrapper: wrapper(qc) });
    return {
      result: hook.result,
      done: async () => {
        await hook.unmount();
        qc.clear();
      },
    };
  }

  it('reads one booking by kind', async () => {
    db.hotel.mockResolvedValue(ok(ho()));
    const { result, done } = await runOne('hotel', 'h1');
    await waitFor(() => {
      expect(result.current.row).toBeDefined();
    });
    expect(db.hotel).toHaveBeenCalledWith(USER, 'h1');
    expect(result.current.row?.id).toBe('h1');
    expect(result.current.fromWallet).toBeNull();
    expect(result.current.error).toBe(false);
    await done();
  });

  it('falls back to the wallet entry when the read fails', async () => {
    db.event.mockResolvedValue(NETWORK);
    const saved = entry({ kind: 'event', id: 'e1', liveOnly: false });
    load.mockResolvedValue({ userId: USER, savedAt: NOON, entries: [entry({}), saved] });
    const { result, done } = await runOne('event', 'e1');
    await waitFor(() => {
      expect(result.current.fromWallet).not.toBeNull();
    });
    expect(result.current.fromWallet?.kind).toBe('event');
    expect(result.current.row).toBeUndefined();
    expect(result.current.error).toBe(false);
    await done();
  });

  it('offline, opens the saved entry', async () => {
    load.mockResolvedValue({
      userId: USER,
      savedAt: NOON,
      entries: [entry({ kind: 'event', id: 'e1', start: '2026-10-20', end: '2026-10-20' })],
    });
    onlineManager.setOnline(false);
    try {
      const { result, done } = await runOne('event', 'e1');
      await waitFor(() => {
        expect(result.current.fromWallet?.id).toBe('e1');
      });
      expect(db.event).not.toHaveBeenCalled();
      await done();
    } finally {
      onlineManager.setOnline(true);
    }
  });

  it('does not vouch for a saved entry that has ended since', async () => {
    db.hotel.mockResolvedValue(NETWORK);
    load.mockResolvedValue({
      userId: USER,
      savedAt: NOON,
      entries: [
        entry({ id: 'h1', start: '2026-10-10', end: '2026-10-12', when: 'today' }),
        entry({ id: 'h2', start: TODAY, end: '2026-10-15', when: 'upcoming' }),
      ],
    });
    const ended = await runOne('hotel', 'h1');
    await waitFor(() => {
      expect(ended.result.current.error).toBe(true);
    });
    expect(ended.result.current.fromWallet).toBeNull();
    await ended.done();

    const today = await runOne('hotel', 'h2');
    await waitFor(() => {
      expect(today.result.current.fromWallet).not.toBeNull();
    });
    expect(today.result.current.fromWallet?.when).toBe('today');
    await today.done();
  });

  describe('a booking the database read does not show (maybe a friend sent it)', () => {
    const group = {
      booking_id: 'b9',
      from_name: 'Ada',
      listing: {
        id: 'l9',
        title: 'Jazz night',
        image: null,
        location: 'Eko',
        event_date: '2026-10-20T00:00:00',
        event_time: null,
        require_dynamic_ticket: true,
      },
      tickets: [{ id: 'r1', ticket_type: 'VIP', ticket_index: 1, checked_in_at: null }],
    };
    async function open(cachedReceived: (typeof group)[] | undefined) {
      db.event.mockResolvedValue(ok(null));
      const qc = makeQueryClient();
      qc.setQueryData(customerKeys.bookings(USER), {
        events: [],
        hotels: [],
        apartments: [],
        received: cachedReceived,
      });
      const hook = await renderHook(() => useBooking(USER, 'event', 'b9'), {
        wrapper: wrapper(qc),
      });
      return {
        result: hook.result,
        done: async () => {
          await hook.unmount();
          qc.clear();
        },
      };
    }

    for (const [name, cached] of [
      ['received unknown', undefined],
      ['a known received list without it', []],
    ] as const) {
      it(`${name}: a failed /mine read is a load error, never "not yours"`, async () => {
        mockMine.mockResolvedValue({ ok: false, error: { kind: 'unavailable', status: 503 } });
        const { result, done } = await open(cached === undefined ? undefined : [...cached]);
        await waitFor(() => {
          expect(result.current.error).toBe(true);
        });
        expect(mockMine).toHaveBeenCalledTimes(1);
        expect(result.current.row).toBeUndefined();
        await done();
      });

      it(`${name}: a successful /mine read decides`, async () => {
        mockMine.mockResolvedValue(
          ok({ events: [], hotels: [], apartments: [], received_tickets: [group] }),
        );
        const { result, done } = await open(cached === undefined ? undefined : [...cached]);
        await waitFor(() => {
          expect(result.current.row?.id).toBe('b9');
        });
        expect(result.current.received).toEqual({ fromName: 'Ada' });
        await done();
      });
    }

    it('only a successful /mine read that lacks it is "not yours"', async () => {
      const { result, done } = await open([]);
      await waitFor(() => {
        expect(result.current.row).toBeNull();
      });
      expect(mockMine).toHaveBeenCalledTimes(1);
      await done();
    });

    it('already in the cached received list: no extra read', async () => {
      const { result, done } = await open([group]);
      await waitFor(() => {
        expect(db.event).toHaveBeenCalled();
      });
      await waitFor(() => {
        expect(result.current.row?.id).toBe('b9');
      });
      expect(mockMine).not.toHaveBeenCalled();
      await done();
    });
  });

  it('is an error when the read fails and the wallet lacks it', async () => {
    db.event.mockResolvedValue(NETWORK);
    load.mockResolvedValue({ userId: USER, savedAt: NOON, entries: [entry({})] });
    const { result, done } = await runOne('event', 'e1');
    await waitFor(() => {
      expect(result.current.error).toBe(true);
    });
    expect(result.current.fromWallet).toBeNull();
    await done();
  });
});

describe('signed out (no user id)', () => {
  it('useMyBookings reads nothing with no user', async () => {
    const qc = makeQueryClient();
    const hook = await renderHook(() => useMyBookings(''), { wrapper: wrapper(qc) });
    expect(hook.result.current.loading).toBe(false);
    expect(hook.result.current.bookings).toBeNull();
    expect(hook.result.current.error).toBe(false);
    await act(async () => {
      await hook.result.current.refetch();
    });
    expect(db.events).not.toHaveBeenCalled();
    expect(db.hotels).not.toHaveBeenCalled();
    expect(load).not.toHaveBeenCalled();
    await hook.unmount();
    qc.clear();
  });

  it('useBooking reads nothing with no user', async () => {
    const qc = makeQueryClient();
    const hook = await renderHook(() => useBooking('', 'event', 'e1'), { wrapper: wrapper(qc) });
    expect(hook.result.current.row).toBeUndefined();
    expect(hook.result.current.error).toBe(false);
    await act(async () => {
      await hook.result.current.refetch();
    });
    expect(db.event).not.toHaveBeenCalled();
    expect(load).not.toHaveBeenCalled();
    await hook.unmount();
    qc.clear();
  });
});

it('useMyBookings: returning to the screen reads nothing with no user', async () => {
  const qc = makeQueryClient();
  mockFocused = false;
  const hook = await renderHook(() => useMyBookings(''), { wrapper: wrapper(qc) });
  mockFocused = true;
  await hook.rerender({});
  expect(db.events).not.toHaveBeenCalled();
  expect(db.hotels).not.toHaveBeenCalled();
  await hook.unmount();
  qc.clear();
});

describe('/api/bookings/mine on top of the database read', () => {
  const T = '0b6c8a52-7a0e-4d3f-9a55-6a1f7d1a2b3c';
  const KEYED = `https://bookhushly.com/t/${T}?k=0123456789abcdef0123456789abcdef`;
  const received = {
    booking_id: 'b9',
    from_name: 'Ada',
    listing: {
      id: 'l9',
      title: 'Jazz night',
      image: null,
      location: 'Eko',
      event_date: '2026-10-20T00:00:00',
      event_time: null,
      require_dynamic_ticket: true,
    },
    tickets: [{ id: 'r1', ticket_type: 'VIP', ticket_index: 1, checked_in_at: null, seat: 'B7' }],
  };
  const mineWith = (tickets: NonNullable<EventBookingRow['tickets']>) => ({
    ok: true as const,
    value: { events: [ev({ tickets })], hotels: [], apartments: [], received_tickets: [received] },
  });
  const t1 = { id: 't1', ticket_type: 'Regular', ticket_index: 1, checked_in_at: null };

  it('merges the received tickets, the printed url and who holds each ticket', async () => {
    db.events.mockResolvedValue(
      ok([
        ev({
          tickets: [
            { ...t1, holder_id: USER },
            { ...t1, id: 't2', ticket_index: 2, holder_id: 'friend' },
          ],
        }),
      ]),
    );
    mockMine.mockResolvedValue(
      mineWith([{ ...t1, holder: 'me', print_url: KEYED, pending_to: 'p@x.com' }]),
    );
    const { result, done } = await run();
    const tickets = result.current.rows?.events[0]?.tickets;
    expect(tickets?.[0]).toMatchObject({ holder: 'me', print_url: KEYED, pending_to: 'p@x.com' });
    // Not in /mine: the database's holder_id still says it is someone else's.
    expect(tickets?.[1]).toMatchObject({ holder: 'other', print_url: null });
    expect(result.current.rows?.received).toHaveLength(1);
    expect(result.current.bookings?.upcoming.map((b) => b.id)).toContain('b9');
    expect(result.current.bookings?.upcoming.find((b) => b.id === 'b9')?.received).toEqual({
      fromName: 'Ada',
    });
    await done();
  });

  it('calls /mine with a short timeout, no retries and the query signal', async () => {
    const { done } = await run();
    const [client, signal, bound] = mockMine.mock.calls[0] ?? [];
    expect(client).toBeDefined();
    expect(signal).toBeInstanceOf(AbortSignal);
    expect(bound).toEqual({ timeoutMs: 8000, maxRetries: 0 });
    await done();
  });

  it('a failed /mine read with nothing before leaves received unknown, never empty', async () => {
    for (const failure of [
      { ok: false as const, error: { kind: 'network' as const } },
      { ok: false as const, error: { kind: 'unavailable' as const, status: 503 } },
      { ok: false as const, error: { kind: 'rateLimited' as const } },
      { ok: false as const, error: { kind: 'validation' as const } },
    ]) {
      mockMine.mockResolvedValue(failure);
      const { result, done } = await run();
      // The lists still load from the database...
      expect(result.current.error).toBe(false);
      expect(result.current.rows?.events).toHaveLength(1);
      // ...and what friends sent is unknown, not "none".
      expect(result.current.rows?.received).toBeUndefined();
      await done();
    }
  });

  it('a failed /mine read still loads the lists from the database', async () => {
    mockMine.mockResolvedValue({ ok: false, error: { kind: 'network' } });
    const { result, done } = await run();
    expect(result.current.error).toBe(false);
    expect(result.current.rows?.received).toBeUndefined();
    expect(result.current.rows?.events[0]?.tickets?.[0]).toMatchObject({ holder: 'me' });
    await done();
  });

  it('a failed /mine refetch carries the received tickets, printed urls and sends forward', async () => {
    db.events.mockResolvedValue(ok([ev({ tickets: [{ ...t1, holder_id: USER }] })]));
    mockMine.mockResolvedValue(
      mineWith([{ ...t1, holder: 'me', print_url: KEYED, pending_to: 'p@x.com' }]),
    );
    const { result, done } = await run();
    expect(result.current.rows?.received).toHaveLength(1);
    mockMine.mockResolvedValue({ ok: false, error: { kind: 'unavailable', status: 503 } });
    // A positive control: the refetch's own data (a second booking) is on screen.
    db.events.mockResolvedValue(
      ok([ev({ tickets: [{ ...t1, holder_id: USER }] }), ev({ id: 'e2', tickets: [] })]),
    );
    await act(async () => {
      await result.current.refetch();
    });
    await waitFor(() => {
      expect(result.current.rows?.events).toHaveLength(2);
    });
    expect(mockMine).toHaveBeenCalledTimes(2);
    expect(result.current.rows?.received?.map((g) => g.booking_id)).toEqual(['b9']);
    expect(result.current.rows?.events[0]?.tickets?.[0]).toMatchObject({
      holder: 'me',
      print_url: KEYED,
      pending_to: 'p@x.com',
    });
    expect(result.current.bookings?.upcoming.map((b) => b.id)).toContain('b9');
    await done();
  });

  describe('how long a failed /mine may be carried forward', () => {
    const DAY = 24 * 60 * 60 * 1000;
    const failed503 = { ok: false as const, error: { kind: 'unavailable' as const, status: 503 } };
    const mineOne = (extra: Partial<NonNullable<EventBookingRow['tickets']>[number]>) =>
      mineWith([{ ...t1, holder: 'me', print_url: KEYED, ...extra }]);

    // The failed refetch has landed once the second database load (a second booking, e2) shows.
    async function refetchFailing(
      h: Awaited<ReturnType<typeof run>>,
      afterMs: number,
    ): Promise<void> {
      mockNow += afterMs;
      mockMine.mockResolvedValue(failed503);
      db.events.mockResolvedValue(
        ok([ev({ tickets: [{ ...t1, holder_id: USER }] }), ev({ id: 'e2', tickets: [] })]),
      );
      await act(async () => {
        await h.result.current.refetch();
      });
      await waitFor(() => {
        expect(h.result.current.rows?.events).toHaveLength(2);
      });
      expect(mockMine).toHaveBeenCalledTimes(2);
      expect(h.qc.isFetching()).toBe(0);
    }

    async function firstLoad(extra: Partial<NonNullable<EventBookingRow['tickets']>[number]>) {
      db.events.mockResolvedValue(ok([ev({ tickets: [{ ...t1, holder_id: USER }] })]));
      mockMine.mockResolvedValue(mineOne(extra));
      return run();
    }

    it('within 24 hours of the last good /mine, it is carried', async () => {
      const h = await firstLoad({ pending_to: 'p@x.com', shared_to: 's@x.com' });
      await refetchFailing(h, DAY - 1000);
      expect(h.result.current.rows?.received).toHaveLength(1);
      expect(h.result.current.rows?.events[0]?.tickets?.[0]).toMatchObject({
        print_url: KEYED,
        pending_to: 'p@x.com',
        shared_to: 's@x.com',
      });
      await h.done();
    });

    it('after 24 hours, received is unknown and sends are dropped', async () => {
      const h = await firstLoad({ pending_to: 'p@x.com', shared_to: 's@x.com' });
      await refetchFailing(h, DAY + 1000);
      expect(h.result.current.rows?.received).toBeUndefined();
      expect(h.result.current.rows?.events[0]?.tickets?.[0]).toMatchObject({
        holder: 'me',
        pending_to: null,
        shared_to: null,
      });
      await h.done();
    });

    it('a carried send the outgoing list shows declined is dropped', async () => {
      const h = await firstLoad({ pending_to: 'p@x.com' });
      expect(h.result.current.rows?.events[0]?.tickets?.[0]?.pending_to).toBe('p@x.com');
      h.qc.setQueryData(customerKeys.shares(USER, 'outgoing'), [
        { id: 's1', ticketId: 't1', status: 'declined', toEmail: 'p@x.com' },
      ]);
      await refetchFailing(h, 1000);
      expect(h.result.current.rows?.events[0]?.tickets?.[0]?.pending_to).toBeNull();
      await h.done();
    });

    it('a carried send the outgoing list still shows pending is kept', async () => {
      const h = await firstLoad({ pending_to: 'p@x.com' });
      h.qc.setQueryData(customerKeys.shares(USER, 'outgoing'), [
        { id: 's1', ticketId: 't1', status: 'pending', toEmail: 'p@x.com' },
      ]);
      await refetchFailing(h, 1000);
      expect(h.result.current.rows?.events[0]?.tickets?.[0]?.pending_to).toBe('p@x.com');
      await h.done();
    });

    it('past 24 hours the wallet still keeps the keyed printed url, and the details load errors', async () => {
      const h = await firstLoad({});
      load.mockResolvedValue({
        userId: USER,
        savedAt: NOON,
        entries: [
          {
            ...entry({ kind: 'event', id: 'e1', start: '2026-10-20', end: '2026-10-20' }),
            tickets: [
              {
                id: 't1',
                index: 1,
                total: 1,
                type: 'Regular',
                seat: null,
                admittedAt: null,
                printUrl: KEYED,
                away: null,
              },
            ],
            liveOnly: true,
          },
        ],
      });
      mockGen += 1;
      await refetchFailing(h, DAY + 1000);
      await waitFor(() => {
        expect(ownSaves()).not.toHaveLength(0);
      });
      const saved = ownSaves()[0]?.[1];
      const own = saved?.find((e) => e.id === 'e1');
      expect(own?.tickets?.map((t) => t.printUrl)).toEqual([KEYED]);
      // received is unknown now: a booking the database doesn't show is a load error, never null.
      mockMine.mockResolvedValue(failed503);
      db.event.mockResolvedValue(ok(null));
      const d = await renderHook(() => useBooking(USER, 'event', 'b9'), {
        wrapper: wrapper(h.qc),
      });
      await waitFor(() => {
        expect(d.result.current.error).toBe(true);
      });
      expect(d.result.current.row).toBeUndefined();
      await d.unmount();
      await h.done();
    });
  });

  it('a failed /mine refetch: the database holder still decides (a given-away ticket)', async () => {
    db.events.mockResolvedValue(ok([ev({ tickets: [{ ...t1, holder_id: USER }] })]));
    mockMine.mockResolvedValue(
      mineWith([{ ...t1, holder: 'me', print_url: KEYED, pending_to: 'p@x.com' }]),
    );
    const { result, done } = await run();
    // The friend accepted since: the database says it is theirs; /mine is down.
    db.events.mockResolvedValue(ok([ev({ tickets: [{ ...t1, holder_id: 'friend' }] })]));
    mockMine.mockResolvedValue({ ok: false, error: { kind: 'network' } });
    await act(async () => {
      await result.current.refetch();
    });
    await waitFor(() => {
      expect(result.current.rows?.events[0]?.tickets?.[0]?.holder_id).toBe('friend');
    });
    expect(result.current.rows?.events[0]?.tickets?.[0]).toMatchObject({
      holder: 'other',
      print_url: null,
      pending_to: null,
    });
    await done();
  });

  it('a failed /mine read still saves the wallet, keeping the saved received and printed urls', async () => {
    // The wallet on disk holds a keyed printed url and a received ticket; this load can't see them.
    const SAVED_KEY = 'https://bookhushly.com/t/t1?k=0123456789abcdef0123456789abcdef';
    const ticket = (id: string, printUrl: string) => ({
      id,
      index: 1,
      total: 1,
      type: 'Regular',
      seat: null,
      admittedAt: null,
      printUrl,
      away: null,
    });
    load.mockResolvedValue({
      userId: USER,
      savedAt: NOON - 1000,
      entries: [
        {
          ...entry({ kind: 'event', id: 'e1', start: '2026-10-20', end: '2026-10-20' }),
          tickets: [ticket('t1', SAVED_KEY), ticket('t2', 'https://bookhushly.com/t/t2?k=1')],
          liveOnly: true,
        },
        {
          ...entry({ kind: 'event', id: 'b9', start: '2026-10-20', end: '2026-10-20' }),
          tickets: [ticket('r1', 'https://bookhushly.com/t/r1')],
          liveOnly: true,
        },
      ],
    });
    // t2 was given away since the wallet was saved: the database says a friend holds it.
    db.events.mockResolvedValue(
      ok([
        ev({
          tickets: [
            { ...t1, holder_id: USER },
            { ...t1, id: 't2', ticket_index: 2, holder_id: 'friend' },
          ],
        }),
      ]),
    );
    mockMine.mockResolvedValue({ ok: false, error: { kind: 'network' } });
    const { done } = await run();
    // The save waits for idle, the session and (when /mine failed) a wallet read: slow under load,
    // where a second load can save again with the same entries. The first save is what's checked.
    await waitFor(
      () => {
        expect(ownSaves()).not.toHaveLength(0);
      },
      { timeout: 5000 },
    );
    const entries = ownSaves()[0]?.[1] ?? [];
    const own = entries.find((e) => e.id === 'e1');
    expect(own?.tickets?.map((t) => [t.id, t.printUrl])).toEqual([['t1', SAVED_KEY]]);
    expect(entries.find((e) => e.id === 'b9')?.tickets?.map((t) => t.id)).toEqual(['r1']);
    await done();
  });

  it('the wallet keeps received tickets and drops a ticket given away', async () => {
    db.events.mockResolvedValue(
      ok([ev({ tickets: [t1, { ...t1, id: 't2', ticket_index: 2, holder_id: 'friend' }] })]),
    );
    mockMine.mockResolvedValue(mineWith([{ ...t1, holder: 'me' }]));
    const { done } = await run();
    await waitFor(
      () => {
        expect(ownSaves()).not.toHaveLength(0);
      },
      { timeout: 5000 },
    );
    const entries = ownSaves()[0]?.[1] ?? [];
    expect(entries.find((e) => e.id === 'e1')?.tickets?.map((t) => t.id)).toEqual(['t1']);
    expect(entries.find((e) => e.id === 'b9')?.tickets?.map((t) => t.id)).toEqual(['r1']);
    await done();
  });
});

describe('keepSaved (the wallet when /mine failed)', () => {
  const tk = (id: string, printUrl: string) => ({
    id,
    index: 1,
    total: 1,
    type: 'Regular',
    seat: null,
    admittedAt: null,
    printUrl,
    away: null,
  });
  const KEY = 'https://bookhushly.com/t/t1?k=0123456789abcdef0123456789abcdef';
  const fresh = [
    { ...entry({ kind: 'event', id: 'e1' }), tickets: [tk('t1', 'https://bookhushly.com/t/t1')] },
  ];
  const saved = [
    { ...entry({ kind: 'event', id: 'e1' }), tickets: [tk('t1', KEY)] },
    { ...entry({ kind: 'event', id: 'b9' }), tickets: [tk('r1', 'https://bookhushly.com/t/r1')] },
  ];

  it('nothing saved: the fresh entries as they are', () => {
    expect(keepSaved(fresh, null, { receivedKnown: false, complete: true })).toEqual(fresh);
  });

  it('known received tickets: only the printed urls come from the saved copy', () => {
    const out = keepSaved(fresh, saved, { receivedKnown: true, complete: true });
    expect(out.map((e) => e.id)).toEqual(['e1']);
    expect(out[0]?.tickets?.[0]?.printUrl).toBe(KEY);
  });

  it('a database read at its limit may have left a booking of mine out: nothing extra kept', () => {
    const out = keepSaved(fresh, saved, { receivedKnown: false, complete: false });
    expect(out.map((e) => e.id)).toEqual(['e1']);
  });

  it('a complete read: the saved event it lacks is a received one, kept', () => {
    const out = keepSaved(fresh, saved, { receivedKnown: false, complete: true });
    expect(out.map((e) => e.id)).toEqual(['e1', 'b9']);
  });
});
