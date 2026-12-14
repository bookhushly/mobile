import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import { listShares, respondShare } from '@/features/customer/api/ticketSharesApi';
import { customerKeys } from '@/features/customer/hooks/customerKeys';
import { unsettled } from '@/features/customer/hooks/unsettled';
import type { TicketShare } from '@/features/customer/schemas/ticketShares';
import { useRespondShare } from '@/features/customer/hooks/useTicketShares';
import { IncomingShares } from '@/features/customer/ui/IncomingShares';
import { err, ok } from '@/shared/lib/result';
import { color } from '@/shared/theme';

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
afterEach(async () => {
  // Answers re-read the list after the assertions: let that land inside act before unmounting.
  const settled = qc;
  await waitFor(() => {
    expect(settled.isFetching()).toBe(0);
  });
  await act(() => new Promise<void>((resolve) => setTimeout(resolve, 20)));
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

  it('decline asks to confirm, then answers declined in a neutral tone', async () => {
    respondMock.mockResolvedValue(ok({ status: 'declined' }));
    await show();
    await fireEvent.press(await screen.findByRole('button', { name: 'Decline' }));
    expect(screen.getByText('Decline Ada’s ticket? They can send it again.')).toBeTruthy();
    expect(respondMock).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('decline-confirm'));
    expect(await screen.findByText('Declined')).toBeTruthy();
    expect(respondMock).toHaveBeenCalledWith(expect.anything(), SHARE_ID, false);
    expect(screen.getByTestId('respond-done')).toHaveStyle({
      backgroundColor: color.status.neutral.bg,
    });
  });

  it('Keep it closes the question without answering', async () => {
    await show();
    await fireEvent.press(await screen.findByRole('button', { name: 'Decline' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Keep it' }));
    await waitFor(() => {
      expect(screen.queryByText(/They can send it again/)).toBeNull();
    });
    expect(respondMock).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Accept' })).toBeTruthy();
  });

  it('a sender without a name: "a friend" mid-sentence', async () => {
    listMock.mockResolvedValue(ok([share({ fromName: null })]));
    await show();
    expect(await screen.findByText('A friend sent you a ticket for Afrobeats night')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Decline' }));
    expect(screen.getByText('Decline a friend’s ticket? They can send it again.')).toBeTruthy();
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

  it('sharing_closed says the ticket stays with the sender', async () => {
    respondMock.mockResolvedValue(err({ kind: 'conflict', status: 409, code: 'sharing_closed' }));
    await show();
    await fireEvent.press(await screen.findByRole('button', { name: 'Accept' }));
    expect(
      await screen.findByText('It’s too close to the event to accept. The ticket stays with Ada.'),
    ).toBeTruthy();
  });

  it('sharing_closed without a sender name: "the sender"', async () => {
    listMock.mockResolvedValue(ok([share({ fromName: null })]));
    respondMock.mockResolvedValue(err({ kind: 'conflict', status: 409, code: 'sharing_closed' }));
    await show();
    await fireEvent.press(await screen.findByRole('button', { name: 'Accept' }));
    expect(
      await screen.findByText(
        'It’s too close to the event to accept. The ticket stays with the sender.',
      ),
    ).toBeTruthy();
  });

  it('only one Accept is violet: the highlighted request’s', async () => {
    const OTHER = '99999999-2222-4333-8444-555555555555';
    listMock.mockResolvedValue(ok([share({ id: OTHER, fromName: 'Bola' }), share()]));
    await show(SHARE_ID);
    await screen.findByTestId(`accept-${SHARE_ID}`);
    expect(screen.getByTestId(`accept-${SHARE_ID}`)).toHaveStyle({
      backgroundColor: color.actionFill,
    });
    expect(screen.getByTestId(`accept-${OTHER}`)).not.toHaveStyle({
      backgroundColor: color.actionFill,
    });
  });

  it('with none highlighted, only the first Accept is violet', async () => {
    const OTHER = '99999999-2222-4333-8444-555555555555';
    listMock.mockResolvedValue(ok([share({ id: OTHER, fromName: 'Bola' }), share()]));
    await show();
    await screen.findByTestId(`accept-${OTHER}`);
    expect(screen.getByTestId(`accept-${OTHER}`)).toHaveStyle({
      backgroundColor: color.actionFill,
    });
    expect(screen.getByTestId(`accept-${SHARE_ID}`)).not.toHaveStyle({
      backgroundColor: color.actionFill,
    });
  });

  it('a highlighted request shows a placeholder while the list loads', async () => {
    listMock.mockReturnValue(new Promise(() => undefined));
    await show(SHARE_ID);
    expect(screen.getByTestId('incoming-share-loading')).toBeTruthy();
  });

  it('a highlighted request that fails to load says so, neutrally (never a refusal)', async () => {
    listMock.mockResolvedValue(err({ kind: 'unavailable', status: 503 }));
    await show(SHARE_ID);
    // After the query's own two retries (1 s, then 2 s).
    expect(
      await screen.findByText(
        'Couldn’t load this request. Pull to refresh.',
        {},
        { timeout: 5000 },
      ),
    ).toBeTruthy();
    expect(screen.getByTestId('incoming-share-failed')).toHaveStyle({
      backgroundColor: color.status.neutral.bg,
    });
  }, 10_000);

  it('without a highlight, a failed list shows nothing', async () => {
    listMock.mockResolvedValue(err({ kind: 'unavailable', status: 503 }));
    await show();
    await waitFor(() => {
      expect(listMock).toHaveBeenCalled();
    });
    expect(screen.queryByText(/Couldn’t load this request/)).toBeNull();
    expect(screen.queryByTestId('incoming-share-loading')).toBeNull();
  });

  it('announces the highlighted request to screen readers', async () => {
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    await show(SHARE_ID);
    await screen.findByTestId(`incoming-share-${SHARE_ID}`);
    await waitFor(() => {
      expect(announce).toHaveBeenCalledWith('Ada sent you a ticket for Afrobeats night');
    });
    announce.mockRestore();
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
