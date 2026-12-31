import { act, render, screen, waitFor } from '@testing-library/react-native';

import { customerKeys } from '@/features/customer/hooks/customerKeys';
import { useBooking } from '@/features/customer/hooks/useBooking';
import { BookingScreen } from '@/features/customer/screens/BookingScreen';

import { ev, makeQueryClient, TODAY, wrapper } from '../../hooks/__tests__/customerTestUtils';

jest.mock('@/features/customer/hooks/useBooking', () => ({ useBooking: jest.fn() }));
// Whose booking it is: only the name and email are read here.
jest.mock('@/features/customer/hooks/useProfile', () => ({
  useProfile: () => ({
    profile: {
      id: 'u1',
      name: 'Ada Obi',
      email: 'me@example.com',
      phone: null,
      state: null,
      address: null,
    },
    loading: false,
    error: false,
    refetch: () => Promise.resolve(),
  }),
}));
jest.mock('@/shared/api/instance', () => ({
  api: {},
  clock: { serverNow: () => Date.parse('2026-10-13T11:00:00Z') },
}));
jest.mock('@/features/customer/ui/BookingActions', () => {
  const { Text } = jest.requireActual<typeof import('react-native')>('react-native');
  const { createElement } = jest.requireActual<typeof import('react')>('react');
  return { BookingActions: () => createElement(Text, null, 'manage section') };
});
// Sharing is on, so a held ticket would offer "Send to a friend": a received one must not.
jest.mock('@/features/customer/api/ticketSharesApi', () => ({
  listShares: () => Promise.resolve({ ok: true, value: [] }),
}));
jest.mock('expo-router', () => ({ useIsFocused: () => true }));
jest.mock('@/shared/supabase/client', () => ({ supabase: { auth: {} } }));

const ID = '0b6f1f4e-2c1a-4f6e-9a39-6f0e7d2b9c11';

async function open(received: { fromName: string } | null) {
  jest.mocked(useBooking).mockReturnValue({
    row: ev({
      id: ID,
      total_amount: null,
      tickets: [{ id: 't1', ticket_type: 'VIP', ticket_index: 1, checked_in_at: null }],
    }),
    received,
    fromWallet: null,
    savedAt: null,
    today: TODAY,
    error: false,
    fresh: true,
    refetch: jest.fn(() => Promise.resolve()),
  });
  const qc = makeQueryClient();
  await render(
    <BookingScreen
      userId="u1"
      email="me@example.com"
      booking={{ kind: 'event', id: ID }}
      onBack={jest.fn()}
      onShowTickets={jest.fn()}
      onShowCheckInCode={jest.fn()}
      onTransferred={jest.fn()}
      onSeeWallet={jest.fn()}
      onHelp={jest.fn()}
      onPay={jest.fn()}
      onBookAgain={jest.fn()}
    />,
    { wrapper: wrapper(qc) },
  );
  // Sharing is on: wait for that answer, so "no Send" is never read before it lands.
  await waitFor(() => {
    expect(qc.getQueryState(customerKeys.shares('u1', 'outgoing'))?.status).toBe('success');
  });
  // TanStack hands the answer to the section on a timer: let it re-render inside act.
  await act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));
}

it('a received booking shows who sent it, its tickets, and no Manage section', async () => {
  await open({ fromName: 'Ada' });
  expect(screen.getByText('Sent by Ada')).toBeTruthy();
  expect(screen.getByLabelText('Ticket 1 · VIP, Valid')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Show tickets' })).toBeTruthy();
  expect(screen.queryByText('manage section')).toBeNull();
  // Never offered on a ticket that was given to me.
  expect(await screen.findByLabelText('Ticket 1 · VIP, Valid')).toBeTruthy();
  expect(screen.queryByRole('button', { name: /to a friend/ })).toBeNull();
  // Nothing of the payment is mine to show.
  expect(screen.queryByLabelText(/^Payment/)).toBeNull();
});

it('an own booking still has its Manage section and no "Sent by" line', async () => {
  await open(null);
  expect(screen.getByText('manage section')).toBeTruthy();
  expect(screen.queryByText(/^Sent by /)).toBeNull();
  // Positive control: the same ticket on my own booking does offer Send.
  expect(screen.getByRole('button', { name: 'Send Ticket 1 · VIP to a friend' })).toBeTruthy();
});

it('a sender without a name reads "Sent by a friend" (lowercase mid-sentence)', async () => {
  await open({ fromName: '' });
  expect(screen.getByText('Sent by a friend')).toBeTruthy();
});

it('a received booking still offers "Need help?"', async () => {
  await open({ fromName: 'Ada' });
  expect(screen.getByTestId('booking-need-help')).toBeTruthy();
});
