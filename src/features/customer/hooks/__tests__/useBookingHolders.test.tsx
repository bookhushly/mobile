import { act, renderHook, waitFor } from '@testing-library/react-native';

import { customerDb } from '@/features/customer/api/customerDb';
import { bookingActions } from '@/features/customer/domain/bookingActions';
import { canSendTicket, ownTickets, ticketsOf } from '@/features/customer/domain/tickets';
import { useBooking } from '@/features/customer/hooks/useBooking';
import { customerKeys } from '@/features/customer/hooks/customerKeys';
import type { EventBookingRow } from '@/features/customer/schemas/bookings';
import { ok } from '@/shared/lib/result';

import { ev, makeQueryClient, NOON, TODAY, USER, wrapper } from './customerTestUtils';

jest.mock('@/shared/api/instance', () => ({
  api: {},
  clock: { serverNow: () => Date.parse('2026-10-13T11:00:00Z') },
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

// A real database row: `holder_id` only, no holder / shared_to / pending_to.
function dbRow(): EventBookingRow {
  return ev({
    id: 'e1',
    tickets: [
      { id: 'a', ticket_type: 'VIP', ticket_index: 1, checked_in_at: null, holder_id: USER },
      {
        id: 'b',
        ticket_type: 'VIP',
        ticket_index: 2,
        checked_in_at: null,
        holder_id: 'someone-else',
      },
    ],
  });
}

// Spy, not jest.mocked(obj.method): referencing a method unbound trips the lint rule.
function event(): jest.SpiedFunction<(typeof customerDb)['event']> {
  return jest.spyOn(customerDb, 'event');
}

async function load(): Promise<EventBookingRow> {
  event().mockResolvedValue(ok(dbRow()));
  const qc = makeQueryClient();
  const { result } = await renderHook(() => useBooking(USER, 'event', 'e1'), {
    wrapper: wrapper(qc),
  });
  await waitFor(() => {
    expect(result.current.row).not.toBeUndefined();
  });
  // Settled: no read still running, and TanStack's notify timer flushed inside act.
  await waitFor(() => {
    expect(qc.isFetching()).toBe(0);
  });
  await act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));
  const row = result.current.row;
  if (row == null) throw new Error('no row');
  return row;
}

it('a ticket a friend accepted is away on the fresh read', async () => {
  const row = await load();
  const views = ticketsOf(row);
  expect(views.map((v) => v.away?.state ?? null)).toEqual([null, 'sent']);
  expect(ownTickets(views).map((v) => v.id)).toEqual(['a']);
});

it('transfer, cancel and refund are hidden; Send is not offered for it', async () => {
  const row = await load();
  const out = bookingActions(row, 'event', TODAY, NOON);
  expect(out).not.toContain('transfer');
  expect(out).not.toContain('cancel');
  expect(out).not.toContain('refund');
  const gone = ticketsOf(row)[1];
  if (gone === undefined) throw new Error('no ticket');
  expect(
    canSendTicket({
      ticket: gone,
      available: true,
      received: false,
      start: { date: null, time: null },
      nowMs: NOON,
    }),
  ).toBe(false);
});

it('takes shared_to, pending_to and print_url from the cached /mine rows', async () => {
  event().mockResolvedValue(ok(dbRow()));
  const qc = makeQueryClient();
  const mine = ev({
    id: 'e1',
    tickets: [
      {
        id: 'a',
        ticket_type: 'VIP',
        ticket_index: 1,
        checked_in_at: null,
        holder: 'me',
        pending_to: 'p@x.com',
        print_url: 'https://bookhushly.com/t/a?k=0123456789abcdef0123456789abcdef',
      },
      {
        id: 'b',
        ticket_type: 'VIP',
        ticket_index: 2,
        checked_in_at: null,
        holder: 'other',
        shared_to: 'f@x.com',
      },
    ],
  });
  qc.setQueryData(customerKeys.bookings(USER), {
    events: [mine],
    hotels: [],
    apartments: [],
    received: [],
  });
  const { result } = await renderHook(() => useBooking(USER, 'event', 'e1'), {
    wrapper: wrapper(qc),
  });
  await waitFor(() => {
    expect(event()).toHaveBeenCalled();
  });
  await waitFor(() => {
    expect(result.current.row?.tickets?.[0]?.pending_to).toBe('p@x.com');
  });
  await waitFor(() => {
    expect(qc.isFetching()).toBe(0);
  });
  await act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));
  const views = ticketsOf(result.current.row as EventBookingRow);
  expect(views[0]?.away).toEqual({ to: 'p@x.com', state: 'pending' });
  expect(views[0]?.printUrl).toContain('?k=');
  expect(views[1]?.away).toEqual({ to: 'f@x.com', state: 'sent' });
});

// The list was cached earlier; the fresh database read says who holds each ticket now.
async function withCache(cached: 'me' | 'other', dbHolder: string) {
  const fresh = ev({
    id: 'e1',
    tickets: [
      { id: 'a', ticket_type: 'VIP', ticket_index: 1, checked_in_at: null, holder_id: dbHolder },
    ],
  });
  event().mockResolvedValue(ok(fresh));
  const qc = makeQueryClient();
  qc.setQueryData(customerKeys.bookings(USER), {
    events: [
      ev({
        id: 'e1',
        tickets: [
          {
            id: 'a',
            ticket_type: 'VIP',
            ticket_index: 1,
            checked_in_at: null,
            holder: cached,
            holder_id: cached === 'me' ? USER : 'someone-else',
            pending_to: cached === 'me' ? 'p@x.com' : null,
            shared_to: cached === 'other' ? 'f@x.com' : null,
          },
        ],
      }),
    ],
    hotels: [],
    apartments: [],
    received: [],
  });
  const { result } = await renderHook(() => useBooking(USER, 'event', 'e1'), {
    wrapper: wrapper(qc),
  });
  await waitFor(() => {
    expect(event()).toHaveBeenCalled();
  });
  // Settled on the fresh read, not the cached placeholder.
  await waitFor(() => {
    expect(result.current.row?.tickets?.[0]?.holder_id).toBe(dbHolder);
    expect(result.current.today).toBeTruthy();
  });
  await waitFor(() => {
    expect(qc.isFetching()).toBe(0);
  });
  await act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));
  return result.current.row as EventBookingRow;
}

it('the database holder wins over a stale cached pending send', async () => {
  const row = await withCache('me', 'someone-else');
  const views = ticketsOf(row);
  expect(views[0]?.away?.state).toBe('sent');
  expect(ownTickets(views)).toEqual([]);
  const out = bookingActions(row, 'event', TODAY, NOON);
  expect(out).not.toContain('transfer');
  expect(out).not.toContain('cancel');
  expect(out).not.toContain('refund');
});

it('the database holder wins over a stale cached sent ticket', async () => {
  const row = await withCache('other', USER);
  const views = ticketsOf(row);
  expect(views[0]?.away).toBeNull();
  expect(ownTickets(views)).toHaveLength(1);
});
