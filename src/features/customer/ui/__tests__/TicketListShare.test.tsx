import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { cancelShare, listShares, shareTicket } from '@/features/customer/api/ticketSharesApi';
import type { TicketView } from '@/features/customer/domain/tickets';
import { unsettled } from '@/features/customer/hooks/unsettled';
import type { TicketShare } from '@/features/customer/schemas/ticketShares';
import { TicketList } from '@/features/customer/ui/TicketList';
import { TicketShareSection } from '@/features/customer/ui/TicketShareSection';
import { Button } from '@/shared/ui';
import { err, ok } from '@/shared/lib/result';

import { ev, makeQueryClient, TODAY, USER, wrapper } from '../../hooks/__tests__/customerTestUtils';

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
jest.mock('@/shared/supabase/client', () => ({
  supabase: {
    auth: { getSession: () => Promise.resolve({ data: { session: { user: { id: 'u1' } } } }) },
  },
}));

const shareMock = jest.mocked(shareTicket);
const cancelMock = jest.mocked(cancelShare);
const listMock = jest.mocked(listShares);

const NO_ACCOUNT_COPY =
  'No Bookhushly account uses that email. Ask them to sign up, then send it again.';

function view(p: Partial<TicketView> = {}): TicketView {
  return {
    id: 't1',
    index: 1,
    total: 1,
    type: 'Regular',
    seat: null,
    admittedAt: null,
    printUrl: 'https://bookhushly.com/t/t1',
    away: null,
    ...p,
  };
}

function pendingShare(): TicketShare {
  return {
    id: 's1',
    ticketId: 't1',
    bookingId: 'e1',
    status: 'pending',
    createdAt: '2026-10-20T09:00:00Z',
    decidedAt: null,
    toEmail: 'friend@example.com',
    fromName: null,
    ticket: { type: 'Regular', index: 1, seat: null },
    event: { id: 'l1', title: 'Afrobeats night', eventDate: null, location: null },
  };
}

/** True when some ancestor of `el` groups its children into one accessibility element. */
function insideAccessible(el: { parent: unknown }): boolean {
  let p: unknown = el.parent;
  while (typeof p === 'object' && p !== null && 'props' in p) {
    const props: unknown = p.props;
    if (
      typeof props === 'object' &&
      props !== null &&
      'accessible' in props &&
      props.accessible === true
    )
      return true;
    p = 'parent' in p ? p.parent : null;
  }
  return false;
}

describe('TicketList sharing rows', () => {
  const onCancelSend = jest.fn();
  it('Send to a friend and Cancel send sit outside the row’s accessible text (VoiceOver can reach them)', async () => {
    await render(
      <TicketList
        tickets={[
          view(),
          view({ id: 't2', index: 2, away: { to: 'friend@example.com', state: 'pending' } }),
        ]}
        today={TODAY}
        canSend={() => true}
        onSend={() => undefined}
        cancelAction={() => <Button label="Cancel send" onPress={onCancelSend} />}
      />,
    );
    const send = screen.getByRole('button', { name: 'Send Ticket 1 · Regular to a friend' });
    const cancel = screen.getByRole('button', { name: /^Cancel send/ });
    expect(insideAccessible(send)).toBe(false);
    expect(insideAccessible(cancel)).toBe(false);
    // The row's text is still one element, with the waiting line in its label.
    expect(
      screen.getByLabelText(/Ticket 2 · Regular, Valid, Waiting for friend@example.com/),
    ).toBeTruthy();
  });

  it('pending row shows Waiting for and Cancel send', async () => {
    await render(
      <TicketList
        tickets={[view({ away: { to: 'friend@example.com', state: 'pending' } })]}
        today={TODAY}
        canSend={() => false}
        cancelAction={() => <Button label="Cancel send" onPress={onCancelSend} />}
      />,
    );
    expect(screen.getByText('Waiting for friend@example.com to accept')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: /^Cancel send/ }));
    expect(onCancelSend).toHaveBeenCalledTimes(1);
  });

  it('sent ticket shows Sent to and no send action', async () => {
    await render(
      <TicketList
        tickets={[view({ away: { to: 'friend@example.com', state: 'sent' } })]}
        today={TODAY}
        canSend={() => true}
        onSend={jest.fn()}
      />,
    );
    expect(screen.getByText('Sent to friend@example.com')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /to a friend/ })).toBeNull();
    expect(screen.queryByText('Valid')).toBeNull();
  });

  it('says "a friend" when the server did not give the recipient', async () => {
    await render(
      <TicketList
        tickets={[
          view({ away: { to: '', state: 'sent' } }),
          view({ id: 't2', index: 2, away: { to: '', state: 'pending' } }),
        ]}
        today={TODAY}
        canSend={() => false}
        cancelAction={() => null}
      />,
    );
    expect(screen.getByText('Sent to a friend')).toBeTruthy();
    expect(screen.getByText('Waiting for your friend to accept')).toBeTruthy();
  });

  it('offers Send to a friend only where canSend says so', async () => {
    const onSend = jest.fn();
    await render(
      <TicketList
        tickets={[view(), view({ id: 't2', index: 2 })]}
        today={TODAY}
        canSend={(t) => t.id === 't1'}
        onSend={onSend}
      />,
    );
    expect(screen.getAllByRole('button', { name: /to a friend/ })).toHaveLength(1);
    await fireEvent.press(screen.getByRole('button', { name: /to a friend/ }));
    expect(onSend).toHaveBeenCalledWith(expect.objectContaining({ id: 't1' }));
  });
});

// The last section's client: each test ends only once its reads have settled (below).
let lastQc: ReturnType<typeof makeQueryClient> | null = null;
afterEach(async () => {
  const qc = lastQc;
  lastQc = null;
  if (qc === null) return;
  // A send or cancel re-reads the shares after the assertions: let those land inside act,
  // TanStack's notify timer and the action's last state included, before the section unmounts.
  await waitFor(() => {
    expect(qc.isFetching()).toBe(0);
  });
  await act(() => new Promise<void>((resolve) => setTimeout(resolve, 20)));
});

function section(row = ev(), received = false) {
  const qc = makeQueryClient();
  lastQc = qc;
  return render(
    <TicketShareSection
      userId={USER}
      email="me@example.com"
      row={row}
      today={TODAY}
      received={received}
    />,
    {
      wrapper: wrapper(qc),
    },
  );
}

const SEND = { name: 'Send Ticket 1 · Regular to a friend' };

async function sendTo(email: string) {
  await fireEvent.press(await screen.findByRole('button', SEND));
  await fireEvent.changeText(screen.getByTestId('share-email'), email);
  await fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Send' }));
}

beforeEach(() => {
  jest.clearAllMocks();
  shareMock.mockReset();
  cancelMock.mockReset();
  unsettled.clearAll();
  listMock.mockResolvedValue(ok([]));
});

describe('TicketShareSection', () => {
  it('send hidden when sharing unavailable', async () => {
    listMock.mockResolvedValue(err({ kind: 'notFound' }));
    await section();
    await waitFor(() => {
      expect(listMock).toHaveBeenCalled();
    });
    expect(screen.getByText('Valid')).toBeTruthy();
    expect(screen.queryByRole('button', SEND)).toBeNull();
  });

  it('a ticket a friend sent me is never offered for sending on', async () => {
    listMock.mockResolvedValue(ok([]));
    await section(ev(), true);
    await waitFor(() => {
      expect(listMock).toHaveBeenCalled();
    });
    // Let the availability answer land: a held ticket would have its button by now.
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50));
    });
    expect(screen.getByText('Valid')).toBeTruthy();
    expect(screen.queryByRole('button', SEND)).toBeNull();
  });

  it('send hidden after cutoff', async () => {
    // Starts 17:00 Lagos on the 20th: sending closed at 15:00 Lagos; the clock says 11:00 Lagos.
    const base = ev();
    const row = {
      ...base,
      listing: base.listing && { ...base.listing, event_time: '2026-10-20T11:00:00+00:00' },
    };
    await section(row);
    await waitFor(() => {
      expect(listMock).toHaveBeenCalled();
    });
    expect(screen.queryByRole('button', SEND)).toBeNull();
  });

  it('no_account keeps ticket and shows copy', async () => {
    shareMock.mockResolvedValue(err({ kind: 'notFound', code: 'no_account' }));
    await section();
    await sendTo('nobody@example.com');
    expect(await screen.findByText(NO_ACCOUNT_COPY)).toBeTruthy();
    expect(screen.getByText('Valid')).toBeTruthy();
  });

  it('lost send answer rechecks outgoing shares', async () => {
    // The request landed on the server, but its answer never came back.
    shareMock.mockImplementation(() => {
      listMock.mockResolvedValue(ok([pendingShare()]));
      return Promise.resolve(err({ kind: 'network' }));
    });
    await section();
    await sendTo('friend@example.com');
    expect(shareMock).toHaveBeenCalledTimes(1);
    // The row and the sheet's done step both say it is waiting.
    expect(
      await screen.findByText(
        'Sent — waiting for friend@example.com to accept',
        {},
        { timeout: 3000 },
      ),
    ).toBeTruthy();
    expect(await screen.findByText('Waiting for friend@example.com to accept')).toBeTruthy();
    expect(screen.queryByText(/couldn’t/i)).toBeNull();
    expect(shareMock).toHaveBeenCalledTimes(1);
  });

  it('cancels a pending send', async () => {
    listMock.mockResolvedValue(ok([pendingShare()]));
    cancelMock.mockResolvedValue(ok({ ok: true }));
    await section();
    listMock.mockResolvedValue(ok([]));
    await fireEvent.press(await screen.findByRole('button', { name: /^Cancel send/ }));
    await waitFor(() => {
      expect(cancelMock).toHaveBeenCalledWith(expect.anything(), 't1');
    });
    expect(await screen.findByRole('button', SEND)).toBeTruthy();
  });

  it('a failed cancel says try again and the next tap sends the DELETE again', async () => {
    listMock.mockResolvedValue(ok([pendingShare()]));
    cancelMock.mockResolvedValueOnce(err({ kind: 'unavailable', status: 503 }));
    await section();
    await fireEvent.press(await screen.findByRole('button', { name: /^Cancel send/ }));
    expect(await screen.findByText('Couldn’t cancel the send — try again.')).toBeTruthy();
    expect(cancelMock).toHaveBeenCalledTimes(1);
    cancelMock.mockResolvedValueOnce(ok({ ok: true }));
    await fireEvent.press(screen.getByRole('button', { name: /^Cancel send/ }));
    await waitFor(() => {
      expect(cancelMock).toHaveBeenCalledTimes(2);
    });
  });

  it('a successful cancel refreshes the shares and the row can be sent again', async () => {
    listMock.mockResolvedValue(ok([pendingShare()]));
    cancelMock.mockResolvedValue(ok({ ok: true }));
    await section();
    const before = listMock.mock.calls.length;
    listMock.mockResolvedValue(ok([]));
    await fireEvent.press(await screen.findByRole('button', { name: /^Cancel send/ }));
    expect(await screen.findByRole('button', SEND)).toBeTruthy();
    expect(listMock.mock.calls.length).toBeGreaterThan(before);
    expect(screen.queryByRole('button', { name: /^Cancel send/ })).toBeNull();
  });
});
