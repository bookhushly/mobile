import { QueryClient } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';

import { customerDb } from '@/features/customer/api/customerDb';
import {
  cancelShare,
  listShares,
  respondShare,
  shareTicket,
} from '@/features/customer/api/ticketSharesApi';
import { ticketsOf } from '@/features/customer/domain/tickets';
import { customerKeys } from '@/features/customer/hooks/customerKeys';
import { unsettled } from '@/features/customer/hooks/unsettled';
import { useBooking } from '@/features/customer/hooks/useBooking';
import {
  useCancelShare,
  useIncomingShares,
  useRespondShare,
  useShareTicket,
} from '@/features/customer/hooks/useTicketShares';
import type { EventBookingRow } from '@/features/customer/schemas/bookings';
import type { TicketShare } from '@/features/customer/schemas/ticketShares';
import { ok } from '@/shared/lib/result';

import { ev, makeQueryClient, USER, wrapper } from './customerTestUtils';

// The server clock runs 10 s behind the phone's: a share's created_at is in server time.
const SKEW_MS = 10_000;
jest.mock('@/shared/api/instance', () => ({
  api: {},
  clock: { serverNow: () => Date.now() - 10_000 },
}));
jest.mock('@/features/customer/api/ticketSharesApi', () => ({
  shareTicket: jest.fn(),
  cancelShare: jest.fn(),
  listShares: jest.fn(),
  respondShare: jest.fn(),
}));
jest.mock('@/features/customer/api/myBookingsApi', () => ({ fetchMyBookings: jest.fn() }));
jest.mock('@/features/customer/offline/wallet', () => ({
  wallet: { load: jest.fn(() => Promise.resolve(null)), generation: () => 0, save: jest.fn() },
}));
jest.mock('@/shared/supabase/client', () => ({ supabase: { auth: {} } }));
jest.mock('expo-router', () => ({ useIsFocused: () => true }));
jest.mock('@/features/customer/api/customerDb', () => ({
  customerDb: { event: jest.fn(), hotel: jest.fn(), apartment: jest.fn() },
}));

const shareMock = jest.mocked(shareTicket);
const cancelMock = jest.mocked(cancelShare);
const listMock = jest.mocked(listShares);
const respondMock = jest.mocked(respondShare);
const LOST = { ok: false as const, error: { kind: 'network' as const } };

const T1 = { id: 't1', ticket_type: 'VIP', ticket_index: 1, checked_in_at: null };

function share(p: Partial<TicketShare> = {}): TicketShare {
  return {
    id: 's1',
    ticketId: 't1',
    bookingId: 'e1',
    status: 'pending',
    createdAt: '2026-10-13T11:00:00Z',
    decidedAt: null,
    toEmail: 'p@x.com',
    fromName: null,
    ticket: { type: 'VIP', index: 1, seat: null },
    event: { id: 'l1', title: 'Afrobeats night', eventDate: null, location: null },
    ...p,
  };
}

// Every client a test made: each test ends once their reads have settled, inside act.
let clients: QueryClient[] = [];
function client(): QueryClient {
  const qc = makeQueryClient();
  // The hooks' own retries (a failed list is asked twice more) without the 1 s / 2 s waits.
  qc.setDefaultOptions({ queries: { ...qc.getDefaultOptions().queries, retryDelay: 0 } });
  clients.push(qc);
  return qc;
}
afterEach(async () => {
  const made = clients;
  clients = [];
  await waitFor(() => {
    expect(made.every((qc) => qc.isFetching() === 0)).toBe(true);
  });
  await act(() => new Promise<void>((resolve) => setTimeout(resolve, 20)));
  for (const qc of made) qc.clear();
});

beforeEach(() => {
  jest.clearAllMocks();
  unsettled.clearAll();
  // The database row: mine, no sharing columns.
  jest
    .spyOn(customerDb, 'event')
    .mockResolvedValue(ok(ev({ tickets: [{ ...T1, holder_id: USER }] })));
});

// The details screen and the list were cached with what /mine said then.
function seeded(pendingTo: string | null) {
  const qc = client();
  const cachedRow: EventBookingRow = ev({
    tickets: [{ ...T1, holder_id: USER, holder: 'me', pending_to: pendingTo }],
  });
  qc.setQueryData(customerKeys.bookings(USER), {
    events: [cachedRow],
    hotels: [],
    apartments: [],
    received: [],
  });
  qc.setQueryData(customerKeys.booking(USER, 'event', 'e1'), { row: cachedRow, received: null });
  return qc;
}

function awayOnDetails(row: EventBookingRow | null | undefined) {
  return row == null ? undefined : ticketsOf(row)[0]?.away;
}

describe('the details screen follows a send or a cancel (B)', () => {
  it('after Cancel send, the details no longer say "Waiting for"', async () => {
    const qc = seeded('p@x.com');
    cancelMock.mockResolvedValue(ok({ ok: true }));
    listMock.mockResolvedValue(ok([]));
    const { result } = await renderHook(
      () => ({ b: useBooking(USER, 'event', 'e1'), c: useCancelShare(USER, 't1') }),
      { wrapper: wrapper(qc) },
    );
    await waitFor(() => {
      expect(awayOnDetails(result.current.b.row)).toEqual({ to: 'p@x.com', state: 'pending' });
    });
    await act(async () => {
      await result.current.c.cancel();
    });
    expect(result.current.c.state.kind).toBe('done');
    await waitFor(() => {
      expect(awayOnDetails(result.current.b.row)).toBeNull();
    });
  });

  it('after a send, the details show it waiting (so Manage actions hide)', async () => {
    const qc = seeded(null);
    shareMock.mockResolvedValue(
      ok({ id: 's1', ticketId: 't1', toEmail: 'p@x.com', status: 'pending', createdAt: '' }),
    );
    listMock.mockResolvedValue(ok([share()]));
    const { result } = await renderHook(
      () => ({ b: useBooking(USER, 'event', 'e1'), s: useShareTicket(USER, 't1') }),
      { wrapper: wrapper(qc) },
    );
    await waitFor(() => {
      expect(result.current.b.row).toBeTruthy();
    });
    expect(awayOnDetails(result.current.b.row)).toBeNull();
    await act(async () => {
      await result.current.s.send('p@x.com');
    });
    expect(result.current.s.state.kind).toBe('done');
    await waitFor(() => {
      expect(awayOnDetails(result.current.b.row)).toEqual({ to: 'p@x.com', state: 'pending' });
    });
  });
});

describe('lost answers (D)', () => {
  // Phone clock: the POST goes out at SENT; the latch window is 45 s.
  const SENT = Date.parse('2026-10-13T11:00:00Z');
  let now = SENT;
  const serverIso = (phoneMs: number) => new Date(phoneMs - SKEW_MS).toISOString();
  beforeEach(() => {
    now = SENT;
    jest.spyOn(Date, 'now').mockImplementation(() => now);
  });
  afterEach(() => {
    jest.restoreAllMocks();
  });

  async function hookOf<T>(use: () => T) {
    return (await hookWithClient(use)).result;
  }

  async function hookWithClient<T>(use: () => T) {
    const qc = client();
    const invalidate = jest.spyOn(qc, 'invalidateQueries');
    const h = await renderHook(use, { wrapper: wrapper(qc) });
    return { result: h.result, invalidate };
  }
  const outgoingKey = { queryKey: customerKeys.shares(USER, 'outgoing') };

  describe('useShareTicket', () => {
    it('a lost send with nothing on the list yet stays unsure while it may still land', async () => {
      shareMock.mockResolvedValue(LOST);
      listMock.mockResolvedValue(ok([]));
      const r = await hookOf(() => useShareTicket(USER, 't1'));
      await act(async () => {
        await r.current.send('p@x.com');
      });
      expect(r.current.state.kind).toBe('uncertain');
      // Pressing Send again only re-reads: never a second POST.
      await act(async () => {
        await r.current.send('p@x.com');
      });
      expect(shareMock).toHaveBeenCalledTimes(1);
      expect(r.current.state.kind).toBe('uncertain');
      // Past the window, still nothing: it wasn't sent.
      now = SENT + 46_000;
      await act(async () => {
        await r.current.recheck();
      });
      expect(r.current.state.kind).toBe('notDone');
    });

    it.each([
      ['accepted', 'accepted'],
      ['declined', 'notTaken'],
      ['cancelled', 'notTaken'],
      ['expired', 'notTaken'],
    ] as const)(
      'a lost send already %s before Check again is done as %s',
      async (status, ended) => {
        shareMock.mockResolvedValue(LOST);
        listMock.mockResolvedValue(ok([]));
        const r = await hookOf(() => useShareTicket(USER, 't1'));
        await act(async () => {
          await r.current.send('p@x.com');
        });
        listMock.mockResolvedValue(
          ok([
            share({ status, createdAt: serverIso(SENT + 500), decidedAt: serverIso(SENT + 9000) }),
          ]),
        );
        now = SENT + 60_000;
        await act(async () => {
          await r.current.recheck();
        });
        expect(r.current.state).toEqual({ kind: 'done', value: { toEmail: 'p@x.com', ended } });
      },
    );

    // The cached list and the details derive "Waiting for": only a send still waiting may set it.
    async function cachedAfterLostSend(status: TicketShare['status']) {
      const qc = seeded(null);
      shareMock.mockResolvedValue(LOST);
      listMock.mockResolvedValue(ok([]));
      const { result } = await renderHook(() => useShareTicket(USER, 't1'), {
        wrapper: wrapper(qc),
      });
      await act(async () => {
        await result.current.send('p@x.com');
      });
      listMock.mockResolvedValue(
        ok([
          share({ status, createdAt: serverIso(SENT + 500), decidedAt: serverIso(SENT + 9000) }),
        ]),
      );
      now = SENT + 60_000;
      await act(async () => {
        await result.current.recheck();
      });
      const list = qc.getQueryData<{ events: EventBookingRow[] }>(customerKeys.bookings(USER));
      const details = qc.getQueryData<{ row: EventBookingRow | null }>(
        customerKeys.booking(USER, 'event', 'e1'),
      );
      return {
        list: list?.events[0]?.tickets?.[0]?.pending_to,
        details: details?.row?.tickets?.[0]?.pending_to,
      };
    }

    it('a lost send still pending patches "waiting for" into the list and details', async () => {
      expect(await cachedAfterLostSend('pending')).toEqual({
        list: 'p@x.com',
        details: 'p@x.com',
      });
    });

    it.each(['accepted', 'declined'] as const)(
      'a lost send already %s patches no "waiting for"',
      async (status) => {
        expect(await cachedAfterLostSend(status)).toEqual({ list: null, details: null });
      },
    );

    it('an older share of the same ticket is not this send', async () => {
      shareMock.mockResolvedValue(LOST);
      listMock.mockResolvedValue(
        ok([share({ status: 'cancelled', createdAt: serverIso(SENT - 120_000) })]),
      );
      const r = await hookOf(() => useShareTicket(USER, 't1'));
      await act(async () => {
        await r.current.send('p@x.com');
      });
      expect(r.current.state.kind).toBe('uncertain');
      now = SENT + 60_000;
      await act(async () => {
        await r.current.recheck();
      });
      expect(r.current.state.kind).toBe('notDone');
    });
  });

  describe('useRespondShare', () => {
    it('a lost accept that landed is done', async () => {
      respondMock.mockResolvedValue(LOST);
      listMock.mockResolvedValue(ok([share({ status: 'accepted' })]));
      const r = await hookOf(() => useRespondShare(USER, 's1'));
      await act(async () => {
        await r.current.accept();
      });
      expect(r.current.state).toEqual({ kind: 'done', value: 'accepted' });
    });

    it('a lost answer still pending stays unsure, re-reads only, then is not done', async () => {
      respondMock.mockResolvedValue(LOST);
      listMock.mockResolvedValue(ok([share()]));
      const r = await hookOf(() => useRespondShare(USER, 's1'));
      await act(async () => {
        await r.current.decline();
      });
      expect(r.current.state.kind).toBe('uncertain');
      await act(async () => {
        await r.current.accept();
      });
      expect(respondMock).toHaveBeenCalledTimes(1);
      expect(r.current.state.kind).toBe('uncertain');
      now = SENT + 46_000;
      await act(async () => {
        await r.current.recheck();
      });
      expect(r.current.state.kind).toBe('notDone');
    });

    it('a failed re-read is never a refusal', async () => {
      respondMock.mockResolvedValue(LOST);
      listMock.mockResolvedValue({ ok: false, error: { kind: 'unavailable', status: 503 } });
      const r = await hookOf(() => useRespondShare(USER, 's1'));
      await act(async () => {
        await r.current.accept();
      });
      expect(r.current.state.kind).toBe('uncertain');
    });
  });

  describe('a 404 on a share write (switch off vs. not found)', () => {
    const NOT_FOUND = { ok: false as const, error: { kind: 'notFound' as const, code: 'not_found' } };

    it('send: the list 404s too, so sharing is off (and the list is re-read)', async () => {
      shareMock.mockResolvedValue(NOT_FOUND);
      listMock.mockResolvedValue(NOT_FOUND);
      const r = await hookOf(() => useShareTicket(USER, 't1'));
      await act(async () => {
        await r.current.send('p@x.com');
      });
      expect(r.current.state).toMatchObject({ kind: 'refused', reason: 'sharingOff' });
      expect(listMock).toHaveBeenCalledWith(expect.anything(), 'outgoing');
    });

    it('send: the list answers, so it really is not found', async () => {
      shareMock.mockResolvedValue(NOT_FOUND);
      listMock.mockResolvedValue(ok([]));
      const r = await hookOf(() => useShareTicket(USER, 't1'));
      await act(async () => {
        await r.current.send('p@x.com');
      });
      expect(r.current.state).toMatchObject({ kind: 'refused', reason: 'notFound' });
    });

    it('send: sharing off re-reads the outgoing list (hides the section) and clears the latch', async () => {
      shareMock.mockResolvedValue(NOT_FOUND);
      listMock.mockResolvedValue(NOT_FOUND);
      const { result: r, invalidate } = await hookWithClient(() => useShareTicket(USER, 't1'));
      await act(async () => {
        await r.current.send('p@x.com');
      });
      expect(invalidate).toHaveBeenCalledWith(outgoingKey);
      expect(unsettled.get(USER, 'event', 't1')).toBeNull();
      // A decided answer: pressing Send again posts again, it doesn't just re-read.
      await act(async () => {
        await r.current.send('p@x.com');
      });
      expect(shareMock).toHaveBeenCalledTimes(2);
    });

    it('send: a list that fails for a moment keeps "not found", never "sharing off"', async () => {
      shareMock.mockResolvedValue(NOT_FOUND);
      listMock.mockResolvedValue(LOST);
      const r = await hookOf(() => useShareTicket(USER, 't1'));
      await act(async () => {
        await r.current.send('p@x.com');
      });
      expect(r.current.state).toMatchObject({ kind: 'refused', reason: 'notFound' });
    });

    it('cancel: the list answers, so it really is not found', async () => {
      cancelMock.mockResolvedValue(NOT_FOUND);
      listMock.mockResolvedValue(ok([share()]));
      const r = await hookOf(() => useCancelShare(USER, 't1'));
      await act(async () => {
        await r.current.cancel();
      });
      expect(r.current.state).toMatchObject({ kind: 'refused', reason: 'notFound' });
    });

    it('a lost send whose re-read 404s stays unsure but hides the section', async () => {
      shareMock.mockResolvedValue(LOST);
      listMock.mockResolvedValue(NOT_FOUND);
      const { result: r, invalidate } = await hookWithClient(() => useShareTicket(USER, 't1'));
      await act(async () => {
        await r.current.send('p@x.com');
      });
      expect(r.current.state.kind).toBe('uncertain');
      expect(invalidate).toHaveBeenCalledWith(outgoingKey);
    });

    it('a lost cancel whose re-read 404s stays unsure but hides the section', async () => {
      cancelMock.mockResolvedValue(LOST);
      listMock.mockResolvedValue(NOT_FOUND);
      const { result: r, invalidate } = await hookWithClient(() => useCancelShare(USER, 't1'));
      await act(async () => {
        await r.current.cancel();
      });
      expect(r.current.state.kind).toBe('uncertain');
      expect(invalidate).toHaveBeenCalledWith(outgoingKey);
    });

    it('cancel: the list 404s too, so sharing is off; never re-sends the DELETE', async () => {
      cancelMock.mockResolvedValue(NOT_FOUND);
      listMock.mockResolvedValue(NOT_FOUND);
      const r = await hookOf(() => useCancelShare(USER, 't1'));
      await act(async () => {
        await r.current.cancel();
      });
      expect(r.current.state).toMatchObject({ kind: 'refused', reason: 'sharingOff' });
      expect(cancelMock).toHaveBeenCalledTimes(1);
    });
  });

  describe('useCancelShare', () => {
    it('a lost DELETE still pending never says "Couldn’t cancel" while it may land', async () => {
      cancelMock.mockResolvedValue(LOST);
      listMock.mockResolvedValue(ok([share()]));
      const r = await hookOf(() => useCancelShare(USER, 't1'));
      await act(async () => {
        await r.current.cancel();
      });
      expect(r.current.state.kind).toBe('uncertain');
      // Pressing again re-reads only: never a second DELETE.
      await act(async () => {
        await r.current.cancel();
      });
      expect(cancelMock).toHaveBeenCalledTimes(1);
      expect(r.current.state.kind).toBe('uncertain');
      now = SENT + 46_000;
      await act(async () => {
        await r.current.cancel();
      });
      expect(cancelMock).toHaveBeenCalledTimes(1);
      expect(r.current.state.kind).toBe('notDone');
    });

    it('a lost DELETE that landed is done', async () => {
      cancelMock.mockResolvedValue(LOST);
      listMock.mockResolvedValue(ok([share({ status: 'cancelled' })]));
      const r = await hookOf(() => useCancelShare(USER, 't1'));
      await act(async () => {
        await r.current.cancel();
      });
      expect(r.current.state).toEqual({ kind: 'done', value: true });
    });

    it('a lost DELETE whose send was answered meanwhile says so', async () => {
      cancelMock.mockResolvedValue(LOST);
      listMock.mockResolvedValue(ok([share({ status: 'accepted' })]));
      const r = await hookOf(() => useCancelShare(USER, 't1'));
      await act(async () => {
        await r.current.cancel();
      });
      expect(r.current.state).toEqual({ kind: 'refused', reason: 'notPending' });
    });

    it('not_pending after my own cancel landed is done, not "already answered"', async () => {
      cancelMock.mockResolvedValue({
        ok: false,
        error: { kind: 'conflict', code: 'not_pending' },
      });
      listMock.mockResolvedValue(ok([share({ status: 'cancelled' })]));
      const r = await hookOf(() => useCancelShare(USER, 't1'));
      await act(async () => {
        await r.current.cancel();
      });
      expect(r.current.state).toEqual({ kind: 'done', value: true });
    });

    it('not_pending on an accepted send stays "already answered"', async () => {
      cancelMock.mockResolvedValue({
        ok: false,
        error: { kind: 'conflict', code: 'not_pending' },
      });
      listMock.mockResolvedValue(ok([share({ status: 'accepted' })]));
      const r = await hookOf(() => useCancelShare(USER, 't1'));
      await act(async () => {
        await r.current.cancel();
      });
      expect(r.current.state).toEqual({ kind: 'refused', reason: 'notPending' });
    });
  });
});

describe('useIncomingShares polling (F2)', () => {
  async function intervalAfter(failure: {
    ok: false;
    error: { kind: 'notFound' } | { kind: 'unavailable'; status: number } | { kind: 'network' };
  }) {
    listMock.mockResolvedValue(failure);
    const qc = client();
    const { result } = await renderHook(() => useIncomingShares(USER), { wrapper: wrapper(qc) });
    const query = qc.getQueryCache().find({ queryKey: customerKeys.shares(USER, 'incoming') });
    await waitFor(
      () => {
        expect(query?.state.status).toBe('error');
      },
      { timeout: 5000 },
    );
    // The hook's own options, as its observer holds them.
    const every = query?.observers[0]?.options.refetchInterval;
    const value = typeof every === 'function' && query !== undefined ? every(query) : every;
    return { value, result };
  }

  it('stops when the sharing switch is off (404)', async () => {
    const { value, result } = await intervalAfter({ ok: false, error: { kind: 'notFound' } });
    expect(value).toBe(false);
    expect(result.current.failed).toBe(false);
  });

  it.each([
    ['a 503', { kind: 'unavailable' as const, status: 503 }],
    ['a network error', { kind: 'network' as const }],
  ])(
    'keeps polling after %s (transient)',
    async (_n, error) => {
      const { value, result } = await intervalAfter({ ok: false, error });
      expect(value).toBe(60_000);
      expect(result.current.failed).toBe(true);
    },
    10_000,
  );
});
