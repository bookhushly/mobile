import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react-native';

import { listShares, respondShare } from '@/features/customer/api/ticketSharesApi';
import { customerKeys } from '@/features/customer/hooks/customerKeys';
import { unsettled } from '@/features/customer/hooks/unsettled';
import type { TicketShare } from '@/features/customer/schemas/ticketShares';
import { useRespondShare } from '@/features/customer/hooks/useTicketShares';
import { IncomingShares } from '@/features/customer/ui/IncomingShares';
import { err, ok } from '@/shared/lib/result';

import { makeQueryClient, USER, wrapper } from '../../hooks/__tests__/customerTestUtils';

jest.mock('@/shared/api/instance', () => ({
  api: {},
  clock: { serverNow: () => Date.parse('2026-10-20T10:00:00Z') },
}));
jest.mock('@/features/customer/api/ticketSharesApi', () => ({
  shareTicket: jest.fn(),
  cancelShare: jest.fn(),
  listShares: jest.fn(),
  respondShare: jest.fn(),
}));
jest.mock('expo-router', () => ({ useIsFocused: () => true }));

const listMock = jest.mocked(listShares);
const respondMock = jest.mocked(respondShare);

const SHARE_ID = '11111111-2222-4333-8444-555555555555';

function share(p: Partial<TicketShare> = {}): TicketShare {
  return {
    id: SHARE_ID,
    ticketId: 't1',
    bookingId: 'e1',
    status: 'pending',
    createdAt: '2026-10-20T09:00:00Z',
    decidedAt: null,
    toEmail: null,
    fromName: 'Ada',
    ticket: { type: 'VIP', index: 1, seat: null },
    event: { id: 'l1', title: 'Afrobeats night', eventDate: '2026-10-25', location: null },
    ...p,
  };
}

let qc = makeQueryClient();
beforeEach(() => {
  listMock.mockReset();
  respondMock.mockReset();
  unsettled.clearAll();
  qc = makeQueryClient();
  listMock.mockResolvedValue(ok([share()]));
});
afterEach(() => {
  qc.clear();
});

const show = (highlightId: string | null = null) =>
  render(<IncomingShares userId={USER} highlightId={highlightId} />, { wrapper: wrapper(qc) });

describe('IncomingShares', () => {
  it('renders the request with Accept and Decline', async () => {
    await show();
    expect(await screen.findByText('Ada sent you a ticket for Afrobeats night')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Accept' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Decline' })).toBeTruthy();
  });

  it('renders nothing when there are no requests or the switch is off (404)', async () => {
    listMock.mockResolvedValue(err({ kind: 'notFound' }));
    await show();
    await waitFor(() => {
      expect(listMock).toHaveBeenCalled();
    });
    expect(screen.queryByText(/sent you a ticket/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Accept' })).toBeNull();
  });

  it('on accept the request leaves the list and the bookings query is invalidated', async () => {
    respondMock.mockResolvedValue(ok({ status: 'accepted', ticketId: 't1', bookingId: 'e1' }));
    const spy = jest.spyOn(qc, 'invalidateQueries');
    await show();
    await fireEvent.press(await screen.findByRole('button', { name: 'Accept' }));
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: 'Accept' })).toBeNull();
    });
    expect(respondMock).toHaveBeenCalledWith(expect.anything(), SHARE_ID, true);
    expect(screen.getByText('Added to your tickets')).toBeTruthy();
    const keys = spy.mock.calls.map((c) => JSON.stringify(c[0]?.queryKey));
    expect(keys).toContain(JSON.stringify(customerKeys.bookings(USER)));
    expect(keys).toContain(JSON.stringify(customerKeys.shares(USER, 'incoming')));
  });

  it('decline answers declined', async () => {
    respondMock.mockResolvedValue(ok({ status: 'declined' }));
    await show();
    await fireEvent.press(await screen.findByRole('button', { name: 'Decline' }));
    expect(await screen.findByText('Declined')).toBeTruthy();
    expect(respondMock).toHaveBeenCalledWith(expect.anything(), SHARE_ID, false);
  });

  it('lost accept answer rechecks shares', async () => {
    respondMock.mockResolvedValue(err({ kind: 'timeout' }));
    await show();
    await screen.findByRole('button', { name: 'Accept' });
    listMock.mockResolvedValue(ok([share({ status: 'accepted' })]));
    await fireEvent.press(screen.getByRole('button', { name: 'Accept' }));
    expect(await screen.findByText('Added to your tickets')).toBeTruthy();
    expect(respondMock).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/Couldn’t/)).toBeNull();
  });

  it('a lost answer that cannot be settled asks to check again, never refuses', async () => {
    respondMock.mockResolvedValue(err({ kind: 'network' }));
    await show();
    await fireEvent.press(await screen.findByRole('button', { name: 'Accept' }));
    expect(await screen.findByRole('button', { name: 'Check again' })).toBeTruthy();
    expect(screen.queryByText(/closes 2 hours/)).toBeNull();
    // Check again re-reads and never posts a second time.
    await fireEvent.press(screen.getByRole('button', { name: 'Check again' }));
    expect(respondMock).toHaveBeenCalledTimes(1);
  });

  it('sharing_closed shows the cutoff copy', async () => {
    respondMock.mockResolvedValue(err({ kind: 'conflict', status: 409, code: 'sharing_closed' }));
    await show();
    await fireEvent.press(await screen.findByRole('button', { name: 'Accept' }));
    expect(await screen.findByText('Sending closes 2 hours before the event')).toBeTruthy();
  });

  it('marks the highlighted request', async () => {
    await show(SHARE_ID);
    expect(await screen.findByTestId(`incoming-share-${SHARE_ID}`)).toBeTruthy();
    expect(
      screen.getByTestId(`incoming-share-${SHARE_ID}`).props.accessibilityLabel,
    ).toBeUndefined();
  });
});

describe('IncomingShares: an unconfirmed answer', () => {
  /** A poll that now reads the share as accepted: waits until the list really lost it. */
  async function pollAccepted() {
    listMock.mockResolvedValue(ok([share({ status: 'accepted' })]));
    const before = listMock.mock.calls.length;
    await act(async () => {
      await qc.invalidateQueries({ queryKey: customerKeys.shares(USER, 'incoming') });
    });
    await waitFor(() => {
      expect(listMock.mock.calls.length).toBeGreaterThan(before);
      expect(qc.getQueryData<TicketShare[]>(customerKeys.shares(USER, 'incoming'))).toEqual([
        expect.objectContaining({ status: 'accepted' }),
      ]);
    });
  }

  it('keeps an unconfirmed row when a poll no longer lists it, then reaches Added to your tickets', async () => {
    respondMock.mockResolvedValue(err({ kind: 'timeout' }));
    await show();
    await fireEvent.press(await screen.findByRole('button', { name: 'Accept' }));
    await screen.findByRole('button', { name: 'Check again' });
    await pollAccepted();
    expect(screen.getByText('Ada sent you a ticket for Afrobeats night')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Check again' })).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Check again' }));
    expect(await screen.findByText('Added to your tickets')).toBeTruthy();
    expect(respondMock).toHaveBeenCalledTimes(1);
  });

  it('keeps a row whose accept is still sending when a poll no longer lists it', async () => {
    let resolve: (v: Awaited<ReturnType<typeof respondShare>>) => void = () => undefined;
    respondMock.mockReturnValue(
      new Promise((r) => {
        resolve = r;
      }),
    );
    await show();
    await fireEvent.press(await screen.findByRole('button', { name: 'Accept' }));
    await pollAccepted();
    expect(screen.getByText('Ada sent you a ticket for Afrobeats night')).toBeTruthy();
    await act(async () => {
      resolve(ok({ status: 'accepted', ticketId: 't1', bookingId: 'e1' }));
      await Promise.resolve();
    });
    expect(await screen.findByText('Added to your tickets')).toBeTruthy();
  });
});

describe('useRespondShare: unmounted', () => {
  it('invalidates bookings and shares when an accept lands after the row is gone', async () => {
    let resolve: (v: Awaited<ReturnType<typeof respondShare>>) => void = () => undefined;
    respondMock.mockReturnValue(
      new Promise((r) => {
        resolve = r;
      }),
    );
    const spy = jest.spyOn(qc, 'invalidateQueries');
    const h = await renderHook(() => useRespondShare(USER, SHARE_ID), { wrapper: wrapper(qc) });
    let pending: Promise<unknown> = Promise.resolve();
    await act(() => {
      pending = h.result.current.accept();
    });
    await h.unmount();
    await act(async () => {
      resolve(ok({ status: 'accepted', ticketId: 't1', bookingId: 'e1' }));
      await pending;
    });
    const keys = spy.mock.calls.map((c) => JSON.stringify(c[0]?.queryKey));
    expect(keys).toContain(JSON.stringify(customerKeys.bookings(USER)));
    expect(keys).toContain(JSON.stringify(customerKeys.shares(USER, 'incoming')));
  });
});
