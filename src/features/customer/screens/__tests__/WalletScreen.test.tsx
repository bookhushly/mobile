import { focusManager, onlineManager } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import * as money from '@/features/customer/api/balanceApi';
import { useBalanceHidden } from '@/features/customer/hooks/useBalanceHidden';
import { makeQueryClient, wrapper } from '@/features/customer/hooks/__tests__/customerTestUtils';
import { balanceStore } from '@/features/customer/offline/balanceStore';
import type { Activity, Balance, CanAdd, CanWithdraw } from '@/features/customer/schemas/balance';
import { WalletScreen } from '@/features/customer/screens/WalletScreen';
import { card, type WalletCard } from '@/features/customer/domain/balance/walletState';
import type { ApiError } from '@/shared/lib/errors';
import { err, ok } from '@/shared/lib/result';

const NOW = Date.parse('2026-12-31T13:20:00Z'); // 2:20 pm in Lagos

const mockFocused = { current: true };
jest.mock('expo-router', () => ({ useIsFocused: () => mockFocused.current }));
jest.mock('@/shared/api/instance', () => ({
  api: {},
  clock: { serverNow: () => Date.parse('2026-12-31T13:20:00Z') },
}));
jest.mock('@/features/customer/api/balanceApi');
jest.mock('@/features/customer/offline/balanceStore', () => ({
  balanceStore: { generation: () => 7, save: jest.fn(), load: jest.fn() },
}));
jest.mock('@/features/customer/hooks/useProfile', () => ({
  useProfile: () => ({ profile: { name: 'Ada Obi' } }),
}));

const api = jest.mocked(money);
const store = {
  save: jest.spyOn(balanceStore, 'save'),
  load: jest.spyOn(balanceStore, 'load'),
};
const wallet = (over: Partial<Balance> = {}): Balance => ({
  balance: 52500,
  locked: false,
  known: { spendable: 52500, on_hold: 0, owed: 0 },
  vendor: false,
  ...over,
});
const entry = (over: Partial<Activity> = {}): Activity => ({
  id: 'refund:1',
  kind: 'refund',
  title: 'The Lagoon House Ikoyi',
  detail: 'Refund',
  photo_url: 'https://img.example.com/a.jpg',
  poster: false,
  amount: 52500,
  status: 'done',
  created_at: '2026-12-31T10:00:00Z',
  reference: 'BH-7F3A-29CD',
  ...over,
});
const CAN: CanWithdraw = {
  enabled: true,
  amount: 52500,
  to_bank: 52500,
  to_source: [],
  owed: 0,
  min: 1000,
  left_today: 3,
  identity_verified: true,
  bank_usable_from: null,
};
const ADD: CanAdd = {
  enabled: false,
  min: 1000,
  max: 200000,
  left_today: 5,
  room: 500000,
  methods: ['card'],
  identity_verified: true,
  vendor: false,
  card_blocked: false,
};
const DOWN: ApiError = { kind: 'network' };

function answers(
  o: {
    wallet?: Balance | ApiError;
    entries?: Activity[] | ApiError;
    can?: CanWithdraw | ApiError;
    next?: string | null;
    add?: CanAdd | ApiError;
  } = {},
) {
  const say = <T extends object>(v: T | ApiError) =>
    'kind' in v && !('id' in v) ? err(v) : ok(v as T);
  api.getBalance.mockResolvedValue(say<Balance>(o.wallet ?? wallet()));
  const list = o.entries ?? [entry()];
  api.activityList.mockResolvedValue(
    Array.isArray(list) ? ok({ data: list, next: o.next ?? null }) : err(list),
  );
  api.withdrawOptions.mockResolvedValue(say<CanWithdraw>(o.can ?? CAN));
  api.addOptions.mockResolvedValue(say<CanAdd>(o.add ?? ADD));
}

async function open(about?: WalletCard, tab = false) {
  const h = {
    onAdd: jest.fn(),
    onBack: jest.fn(),
    onWithdraw: jest.fn(),
    onBank: jest.fn(),
    onHelp: jest.fn(),
    onOpenEntry: jest.fn(),
    onBrowse: jest.fn(),
    onAccount: jest.fn(),
  };
  const qc = makeQueryClient();
  await render(
    <WalletScreen
      userId="u1"
      {...(about ? { about } : {})}
      {...h}
      {...(tab ? { onBack: undefined } : {})}
    />,
    {
      wrapper: wrapper(qc),
    },
  );
  return { ...h, qc };
}

beforeEach(() => {
  jest.clearAllMocks();
  store.save.mockResolvedValue(undefined);
  store.load.mockResolvedValue(null);
  useBalanceHidden.setState({ hidden: false });
  onlineManager.setOnline(true);
  answers();
});

it('shows the balance, what just happened, and the list; a row opens its page', async () => {
  const h = await open();
  // It counts up to the amount.
  expect(await screen.findByText('₦52,500', {}, { timeout: 3000 })).toBeTruthy();
  expect(screen.getByText('Available balance')).toBeTruthy();
  expect(await screen.findByText('Your refund is here, Ada')).toBeTruthy();
  await fireEvent.press(
    screen.getByRole('button', { name: 'The Lagoon House Ikoyi, Refund · Today, +₦52,500' }),
  );
  expect(h.onOpenEntry).toHaveBeenCalledWith('refund:1');
  await fireEvent.press(screen.getByRole('button', { name: 'Withdraw' }));
  expect(h.onWithdraw).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole('button', { name: 'Add money' })).toBeNull();
});

it('as a tab it has no Back, also for a vendor', async () => {
  await open(undefined, true);
  expect(await screen.findByRole('header', { name: 'Wallet' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Back' })).toBeNull();
  await screen.unmount();
  answers({ wallet: wallet({ vendor: true }) });
  await open(undefined, true);
  expect(await screen.findByText('Your money is in your earnings')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Back' })).toBeNull();
});

it('keeps a copy for when there is no connection, with when it was read', async () => {
  await open();
  await waitFor(() => {
    expect(store.save).toHaveBeenCalledWith(
      'u1',
      { savedAt: NOW, balance: wallet(), entries: [entry()] },
      7,
    );
  });
});

it('no connection: the saved balance with its time, and nothing that moves money', async () => {
  answers({ wallet: DOWN, entries: DOWN, can: DOWN });
  store.load.mockResolvedValue({
    savedAt: NOW - 600_000,
    balance: wallet(),
    entries: [entry()],
  });
  await open();
  expect(await screen.findByText('Balance as of 2:10 pm today')).toBeTruthy();
  expect(await screen.findByText('₦52,500', {}, { timeout: 3000 })).toBeTruthy();
  expect(screen.getByText('We can’t reach your wallet, Ada')).toBeTruthy();
  expect(screen.getByText('The Lagoon House Ikoyi')).toBeTruthy();
  expect(screen.getByTestId('wallet-withdraw').props.accessibilityState).toEqual({
    disabled: true,
  });
  expect(screen.getByRole('button', { name: /^Call 0201/ })).toBeTruthy();
  expect(store.save).not.toHaveBeenCalled();
});

it('no connection and nothing saved: the money is safe, and never ₦0', async () => {
  answers({ wallet: DOWN, entries: DOWN, can: DOWN });
  await open();
  expect(await screen.findByText('Can’t show it yet')).toBeTruthy();
  expect(screen.getByText(/Your money is safe with us/)).toBeTruthy();
  expect(screen.queryByText(/₦/)).toBeNull();
  answers();
  await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
  expect(await screen.findByText('Your refund is here, Ada')).toBeTruthy();
});

it('a refresh that fails says the balance is older, and keeps it', async () => {
  const h = await open();
  await screen.findByText('Your refund is here, Ada');
  answers({ wallet: { kind: 'unavailable', status: 503 }, entries: DOWN, can: DOWN });
  await act(async () => {
    await h.qc.invalidateQueries();
  });
  expect(await screen.findByText('Balance as of 2:20 pm today')).toBeTruthy();
  expect(screen.getByText('The Lagoon House Ikoyi')).toBeTruthy();
});

it('money on hold is said apart; when it is not known the balance shows without it', async () => {
  answers({ wallet: wallet({ known: { spendable: 30000, on_hold: 22500, owed: 0 } }) });
  await open();
  expect(await screen.findByText('₦22,500 more is on hold')).toBeTruthy();
  expect(await screen.findByText('₦22,500 is on hold')).toBeTruthy();
  expect(screen.getByTestId('wallet-help-row')).toBeTruthy();
});

it('what can be used is not known: the whole balance, and no word about a hold', async () => {
  answers({ wallet: wallet({ known: null }) });
  await open();
  expect(await screen.findByText('Balance')).toBeTruthy();
  expect(screen.queryByText(/on hold/)).toBeNull();
});

it('hidden stays hidden, here and on the hold line', async () => {
  useBalanceHidden.setState({ hidden: true });
  answers({ wallet: wallet({ known: { spendable: 30000, on_hold: 22500, owed: 0 } }) });
  await open();
  expect(await screen.findByText('•••••• more is on hold')).toBeTruthy();
  expect(screen.queryByText('₦30,000')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Show balance' }));
  expect(await screen.findByText('₦30,000', {}, { timeout: 3000 })).toBeTruthy();
});

it('withdrawals off: says so, and the button says why', async () => {
  answers({ can: { ...CAN, enabled: false } });
  await open();
  expect(await screen.findByText('Withdrawals aren’t open yet')).toBeTruthy();
  expect(
    screen.getByRole('button', { name: 'Withdraw. Withdrawals aren’t open yet' }),
  ).toBeDisabled();
});

it('an empty wallet leads on to places to book', async () => {
  answers({
    wallet: wallet({ balance: 0, known: { spendable: 0, on_hold: 0, owed: 0 } }),
    entries: [],
  });
  const h = await open();
  expect(await screen.findByText('Your wallet is ready, Ada')).toBeTruthy();
  expect(screen.queryByText('Transactions')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Hotels' }));
  expect(h.onBrowse).toHaveBeenCalledWith('hotels');
});

it('an entry of a kind and status we don’t know still shows', async () => {
  answers({
    entries: [entry({ kind: 'gift', status: 'odd', title: 'Something new', detail: null })],
  });
  await open();
  expect(
    await screen.findByRole('button', { name: 'Something new, Today, +₦52,500' }),
  ).toBeTruthy();
});

it('older ones come on request', async () => {
  answers({ next: 'cursor' });
  await open();
  const more = await screen.findByRole('button', { name: 'Show older' });
  api.activityList.mockResolvedValue(
    ok({ data: [entry({ id: 'refund:0', title: 'Lagos Jazz Night' })], next: null }),
  );
  await fireEvent.press(more);
  expect(await screen.findByText('Lagos Jazz Night')).toBeTruthy();
  expect(api.activityList).toHaveBeenLastCalledWith({}, 'cursor');
  expect(screen.queryByRole('button', { name: 'Show older' })).toBeNull();
});

it('looking again reads only the newest page, and keeps the older ones', async () => {
  answers({ next: 'cursor' });
  const h = await open();
  const more = await screen.findByRole('button', { name: 'Show older' });
  api.activityList.mockResolvedValue(
    ok({ data: [entry({ id: 'refund:0', title: 'Lagos Jazz Night' })], next: null }),
  );
  await fireEvent.press(more);
  await screen.findByText('Lagos Jazz Night');
  answers({ entries: [entry({ id: 'refund:2', title: 'Ocean View' }), entry()], next: 'cursor' });
  api.activityList.mockClear();
  await act(async () => {
    await h.qc.invalidateQueries();
  });
  expect(await screen.findByText('Ocean View')).toBeTruthy();
  expect(screen.getByText('Lagos Jazz Night')).toBeTruthy();
  expect(api.activityList.mock.calls).toEqual([[{}, null]]);
});

it('pulling to refresh starts the list again', async () => {
  answers({ next: 'cursor' });
  await open();
  const more = await screen.findByRole('button', { name: 'Show older' });
  api.activityList.mockResolvedValue(
    ok({ data: [entry({ id: 'refund:0', title: 'Lagos Jazz Night' })], next: null }),
  );
  await fireEvent.press(more);
  await screen.findByText('Lagos Jazz Night');
  answers({ next: 'cursor' });
  const [scroll] = screen.container.queryAll((n) => n.props.refreshControl !== undefined);
  const { refreshControl } = scroll?.props as {
    refreshControl: { props: { onRefresh: () => void } };
  };
  await act(async () => {
    refreshControl.props.onRefresh();
    await Promise.resolve();
  });
  await waitFor(() => {
    expect(screen.queryByText('Lagos Jazz Night')).toBeNull();
  });
  expect(screen.getByRole('button', { name: 'Show older' })).toBeTruthy();
});

it('older ones that can’t be read can be tried again', async () => {
  answers({ next: 'cursor' });
  await open();
  const more = await screen.findByRole('button', { name: 'Show older' });
  api.activityList.mockResolvedValue(err(DOWN));
  await fireEvent.press(more);
  expect(await screen.findByRole('button', { name: 'Try again' })).toBeTruthy();
  expect(screen.getByText('The Lagoon House Ikoyi')).toBeTruthy();
});

it('only the list failed: the balance stands, and the list can be tried again', async () => {
  answers({ entries: DOWN });
  await open();
  expect(await screen.findByText(/couldn’t load your transactions/)).toBeTruthy();
  expect(screen.queryByText(/can’t reach your wallet/)).toBeNull();
});

it('an approved vendor is sent to their earnings', async () => {
  answers({
    wallet: wallet({ known: null, vendor: true }),
    entries: { kind: 'forbidden', code: 'vendor_wallet' },
  });
  const h = await open();
  await fireEvent.press(await screen.findByRole('button', { name: 'Go to Account' }));
  expect(h.onAccount).toHaveBeenCalledTimes(1);
});

it('offers adding money only once it is open', async () => {
  answers({ add: { ...ADD, enabled: true } });
  const h = await open();
  await fireEvent.press(await screen.findByRole('button', { name: 'Add money' }));
  expect(h.onAdd).toHaveBeenCalledTimes(1);
});

it('says what is happening to money being added in place of its own news, unless it can’t be read', async () => {
  const about = card('We’re confirming your ₦20,000, Ada', 'This is usually quick.');
  await open(about);
  expect(await screen.findByText('We’re confirming your ₦20,000, Ada')).toBeTruthy();
  expect(screen.queryByText('Your refund is here, Ada')).toBeNull();
  await screen.unmount();
  answers({ wallet: DOWN, entries: DOWN });
  await open(about);
  expect(await screen.findByText('We can’t reach your wallet, Ada')).toBeTruthy();
  expect(screen.queryByText('We’re confirming your ₦20,000, Ada')).toBeNull();
});

it('a hidden balance isn’t told by the card under it either', async () => {
  useBalanceHidden.setState({ hidden: true });
  answers({ can: { ...CAN, enabled: false } });
  await open();
  expect(await screen.findByText(/^Your ₦•••••• is safe here, Ada/)).toBeTruthy();
  expect(screen.queryByText(/₦52,500 is safe/)).toBeNull();
});

it('never shows a vendor’s earnings as a wallet, also when the list can’t be read', async () => {
  answers({ wallet: wallet({ known: null, vendor: true }), entries: DOWN });
  await open();
  expect(await screen.findByText('Your money is in your earnings')).toBeTruthy();
});

it.each([
  [true, 2],
  [false, 1],
])(
  'back in the app with the tab in front (%s): each part is read %i times',
  async (front, times) => {
    mockFocused.current = front;
    await open();
    await waitFor(() => {
      expect(api.addOptions).toHaveBeenCalledTimes(1);
      expect(api.getBalance).toHaveBeenCalledTimes(1);
    });
    // Older than the 15 s a reading stays good.
    const later = jest.spyOn(Date, 'now').mockReturnValue(Date.now() + 60_000);
    await act(async () => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
      await Promise.resolve();
    });
    await act(async () => {
      await new Promise((done) => setTimeout(done, 20));
    });
    later.mockRestore();
    focusManager.setFocused(undefined);
    mockFocused.current = true;
    for (const part of [api.getBalance, api.activityList, api.withdrawOptions, api.addOptions])
      expect(part).toHaveBeenCalledTimes(times);
  },
);
