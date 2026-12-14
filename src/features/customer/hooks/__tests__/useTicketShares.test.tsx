import { act, renderHook, waitFor } from '@testing-library/react-native';

import { customerDb } from '@/features/customer/api/customerDb';
import {
  cancelShare,
  listShares,
  shareTicket,
} from '@/features/customer/api/ticketSharesApi';
import { ticketsOf } from '@/features/customer/domain/tickets';
import { customerKeys } from '@/features/customer/hooks/customerKeys';
import { unsettled } from '@/features/customer/hooks/unsettled';
import { useBooking } from '@/features/customer/hooks/useBooking';
import { useCancelShare, useShareTicket } from '@/features/customer/hooks/useTicketShares';
import type { EventBookingRow } from '@/features/customer/schemas/bookings';
import type { TicketShare } from '@/features/customer/schemas/ticketShares';
import { ok } from '@/shared/lib/result';

import { ev, makeQueryClient, USER, wrapper } from './customerTestUtils';

jest.mock('@/shared/api/instance', () => ({
  api: {},
  clock: { serverNow: () => Date.parse('2026-10-13T11:00:00Z') },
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
  const qc = makeQueryClient();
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
