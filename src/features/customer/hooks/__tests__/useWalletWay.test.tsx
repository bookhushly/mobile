import { act, renderHook, waitFor } from '@testing-library/react-native';

import * as money from '@/features/customer/api/balanceApi';
import type { PayFor } from '@/features/customer/domain/checkout/walletChoice';
import { payTopup } from '@/features/customer/hooks/payTopup';
import { customerKeys } from '@/features/customer/hooks/customerKeys';
import { useBalanceHidden } from '@/features/customer/hooks/useBalanceHidden';
import { useWalletWay } from '@/features/customer/hooks/useWalletWay';
import { ok } from '@/shared/lib/result';

import { makeQueryClient, wrapper } from './customerTestUtils';

jest.mock('expo-router', () => ({ useIsFocused: () => true }));
jest.mock('expo-crypto', () => ({ randomUUID: () => 'k' }));
jest.mock('@/shared/api/instance', () => ({ api: {}, clock: { serverNow: () => Date.now() } }));
jest.mock('@/features/customer/api/balanceApi');
jest.mock('@/features/customer/hooks/checkoutBrowser');

const api = jest.mocked(money);
const STAY: PayFor = { type: 'hotel', id: 'b1' };
const holds = (spendable: number) => {
  api.getBalance.mockResolvedValue(
    ok({
      balance: spendable,
      locked: false,
      known: { spendable, on_hold: 0, owed: 0 },
      vendor: false,
    }),
  );
};
type About = Parameters<typeof useWalletWay>[2];
async function setup(over: Partial<About> = {}) {
  const qc = makeQueryClient();
  const h = await renderHook(
    (more: Partial<About>) =>
      useWalletWay('u1', STAY, { total: 44500, name: 'Ada', ...over, ...more }),
    { wrapper: wrapper(qc), initialProps: {} },
  );
  await waitFor(() => {
    expect(h.result.current.settled).toBe(true);
  });
  return { ...h, qc };
}

beforeEach(() => {
  jest.clearAllMocks();
  payTopup.clear();
  useBalanceHidden.setState({ hidden: false });
  holds(52500);
  api.addOptions.mockResolvedValue(
    ok({
      enabled: true,
      min: 1000,
      max: 200000,
      left_today: 5,
      room: 500000,
      methods: ['card'],
      identity_verified: true,
      vendor: false,
      card_blocked: false,
    }),
  );
});

it('the card is picked until they pick the wallet', async () => {
  const { result } = await setup();
  expect(result.current).toMatchObject({ picked: 'card', step: null });
  await act(() => {
    result.current.pick('wallet');
  });
  expect(result.current.step).toMatchObject({ action: 'pay' });
});

it('adding money and coming back shows Pay with the wallet picked', async () => {
  holds(36500);
  const { result, qc } = await setup();
  await act(() => {
    result.current.pick('wallet');
  });
  expect(result.current.step).toMatchObject({ action: 'add', amount: 8000 });
  holds(44500);
  await act(async () => {
    result.current.add();
    payTopup.credit('u1', STAY, 8000);
    await qc.invalidateQueries({ queryKey: customerKeys.money('u1') });
  });
  await waitFor(() => {
    expect(result.current.updating).toBe(false);
  });
  expect(result.current.picked).toBe('wallet');
  expect(result.current.step).toMatchObject({
    action: 'pay',
    hello: { title: 'Your ₦8,000 is in your wallet, Ada' },
  });
});

it('money added for one booking says nothing on another, or to someone else', async () => {
  payTopup.credit('u1', { type: 'hotel', id: 'other' }, 8000);
  payTopup.credit('u2', STAY, 8000);
  const { result } = await setup();
  expect(result.current).toMatchObject({ picked: 'card', credited: null });
});

it('while it may have been paid, what was on screen stays', async () => {
  const { result, rerender, qc } = await setup();
  await act(() => {
    result.current.pick('wallet');
  });
  await rerender({ unsure: true });
  holds(8000); // it was taken
  await act(async () => {
    await qc.invalidateQueries({ queryKey: customerKeys.money('u1') });
  });
  expect(result.current.step).toMatchObject({ action: 'pay' });
  expect(result.current.choice?.label).toBe('Wallet, ₦52,500');
  await rerender({ unsure: false });
  expect(result.current.choice?.label).toBe('Wallet, ₦8,000');
});

it('a balance that can’t be read, or a price not known yet, leaves the card alone', async () => {
  const { result, rerender } = await setup();
  await act(() => {
    result.current.pick('wallet');
  });
  await rerender({ total: null });
  expect(result.current).toMatchObject({ choice: null, picked: 'card', step: null });
});

it('a hidden balance stays hidden; the price and what is missing are still said', async () => {
  useBalanceHidden.setState({ hidden: true });
  const { result, rerender } = await setup();
  expect(result.current.choice).toMatchObject({
    label: 'Wallet',
    line: 'You have enough for this stay',
  });
  await rerender({ total: 60000 });
  expect(result.current.choice).toMatchObject({ label: 'Wallet', line: 'You’re ₦7,500 short' });
});

it('opened again while it may have been paid: never asks for more money', async () => {
  holds(8000); // it was taken
  const { result } = await setup({ unsure: true });
  expect(result.current).toMatchObject({ choice: null, picked: 'card', step: null });
});

it('opened again while it may have been paid: the wallet stays if it still covers this', async () => {
  const { result } = await setup({ unsure: true });
  expect(result.current.choice).toMatchObject({ state: 'enough' });
});
