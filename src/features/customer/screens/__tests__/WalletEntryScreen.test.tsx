import { fireEvent, render, screen } from '@testing-library/react-native';
import { Share } from 'react-native';

import { activityEntry } from '@/features/customer/api/balanceApi';
import { makeQueryClient, wrapper } from '@/features/customer/hooks/__tests__/customerTestUtils';
import type { ActivityDetail } from '@/features/customer/schemas/balance';
import { WalletEntryScreen } from '@/features/customer/screens/WalletEntryScreen';
import { err, ok } from '@/shared/lib/result';

jest.mock('expo-router', () => ({ useIsFocused: () => true }));
jest.mock('@/shared/api/instance', () => ({
  api: {},
  clock: { serverNow: () => Date.parse('2026-12-31T13:20:00Z') },
}));
jest.mock('@/features/customer/api/balanceApi');
jest.mock('@/features/customer/offline/balanceStore', () => ({ balanceStore: {} }));

const ID = '3f2b8c1e-5d4a-4e6f-9a7b-1c2d3e4f5a6b';
const detail = (over: Partial<ActivityDetail> = {}): ActivityDetail => ({
  id: 'withdrawal:1',
  kind: 'withdrawal',
  title: 'GTBank ••••4821',
  detail: null,
  photo_url: null,
  poster: false,
  amount: -52500,
  status: 'on_its_way',
  created_at: '2026-12-31T13:14:00Z',
  reference: 'BH-7F3A-29CD',
  parts: [
    { destination: 'bank', amount: 52500, status: 'sending', bank_name: 'GTBank', last4: '4821' },
  ],
  steps: [
    { title: 'You asked for it', at: '2026-12-31T13:14:00Z', state: 'done' },
    { title: 'GTBank receives it', at: null, state: 'now' },
  ],
  booking: null,
  ...over,
});

async function open() {
  const h = { onBack: jest.fn(), onOpenBooking: jest.fn(), onHelp: jest.fn() };
  await render(<WalletEntryScreen userId="u1" id="withdrawal:1" {...h} />, {
    wrapper: wrapper(makeQueryClient()),
  });
  return h;
}

it('a withdrawal: where it goes, its steps, no fee, and a reference to give us', async () => {
  jest.mocked(activityEntry).mockResolvedValue(ok(detail()));
  const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' });
  const h = await open();
  expect(await screen.findByText('To GTBank ••••4821')).toBeTruthy();
  expect(screen.getByText('−₦52,500')).toBeTruthy();
  expect(screen.getByLabelText('You asked for it, Today, 2:14 pm')).toBeTruthy();
  expect(screen.getByText('Free')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Copy or share the reference' }));
  expect(share).toHaveBeenCalledWith({ message: 'BH-7F3A-29CD' });
  await fireEvent.press(screen.getByTestId('wallet-entry-help'));
  expect(h.onHelp).toHaveBeenCalledTimes(1);
  expect(screen.queryByTestId('wallet-entry-booking')).toBeNull();
});

it('several places: each part, and the one that came back', async () => {
  jest.mocked(activityEntry).mockResolvedValue(
    ok(
      detail({
        status: 'partly_sent',
        parts: [
          {
            destination: 'bank',
            amount: 30000,
            status: 'paid',
            bank_name: 'GTBank',
            last4: '4821',
          },
          { destination: 'source', amount: 22500, status: 'failed', source: 'card', last4: '4081' },
        ],
      }),
    ),
  );
  await open();
  expect(await screen.findByText('Your card ••••4081, came back')).toBeTruthy();
  expect(screen.getByText('₦22,500')).toBeTruthy();
});

it('a refund opens the booking it was for', async () => {
  const booking = { type: 'hotel' as const, id: ID };
  jest
    .mocked(activityEntry)
    .mockResolvedValue(
      ok(detail({ kind: 'refund', title: 'The Lagoon House', amount: 5000, parts: [], booking })),
    );
  const h = await open();
  await fireEvent.press(await screen.findByTestId('wallet-entry-booking'));
  expect(h.onOpenBooking).toHaveBeenCalledWith(booking);
  expect(screen.queryByText('Free')).toBeNull();
});

it('one that isn’t there is not the same as one that didn’t load', async () => {
  jest.mocked(activityEntry).mockResolvedValue(err({ kind: 'notFound' }));
  const h = await open();
  await fireEvent.press(await screen.findByRole('button', { name: 'Back to my wallet' }));
  expect(h.onBack).toHaveBeenCalledTimes(1);
});

it('didn’t load: the money isn’t affected, and it can be tried again', async () => {
  jest.mocked(activityEntry).mockResolvedValue(err({ kind: 'network' }));
  await open();
  expect(await screen.findByText(/Your money isn’t affected/)).toBeTruthy();
  jest.mocked(activityEntry).mockResolvedValue(ok(detail()));
  await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
  expect(await screen.findByText('To GTBank ••••4821')).toBeTruthy();
});
