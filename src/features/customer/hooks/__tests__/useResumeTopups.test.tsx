import { act, renderHook, waitFor } from '@testing-library/react-native';

import { getTopup } from '@/features/customer/api/balanceApi';
import { customerKeys } from '@/features/customer/hooks/customerKeys';
import { holdPayScreen } from '@/features/customer/hooks/openPayScreens';
import { useResumePayments } from '@/features/customer/hooks/useResumePayments';
import { TOPUP } from '@/features/customer/hooks/topupEnd';
import { intentStore } from '@/features/customer/offline/intentStore';
import { topupStore } from '@/features/customer/offline/topupStore';
import type { Topup } from '@/features/customer/schemas/balance';
import { err, ok } from '@/shared/lib/result';

import { makeQueryClient, USER, wrapper } from './customerTestUtils';

let mockIds = 0;
jest.mock('expo-crypto', () => ({ randomUUID: () => `key-0000000${String(++mockIds)}` }));
jest.mock('@/shared/api/instance', () => ({ api: {}, clock: { serverNow: () => Date.now() } }));
jest.mock('@/features/customer/api/checkoutApi');
jest.mock('@/features/customer/api/balanceApi');
jest.mock('@/shared/platform/storage', () => ({
  plainKv: jest.requireActual<typeof import('@/shared/lib/kv')>('@/shared/lib/kv').memoryKv(),
}));

const get = jest.mocked(getTopup);
const T = { id: 't1', amount: 20000, method: 'card' };
const is = (status: string) => ok<Topup>({ ...T, status });

async function start() {
  const qc = makeQueryClient();
  const invalidated = jest.spyOn(qc, 'invalidateQueries');
  await renderHook(
    () => {
      useResumePayments(USER);
    },
    { wrapper: wrapper(qc) },
  );
  await waitFor(() => {
    expect(get).toHaveBeenCalledWith({}, 't1');
  });
  await act(async () => {
    await topupStore.list(USER);
  });
  return invalidated;
}

beforeEach(async () => {
  jest.clearAllMocks();
  await topupStore.wipe();
  await topupStore.put(USER, T);
});

it('killed while Paystack was open: the next start asks, and reads the wallet again', async () => {
  const { key } = await intentStore.open(USER, 'add:2000000:card');
  get.mockResolvedValue(is('credited'));
  const invalidated = await start();
  await waitFor(() => {
    expect(invalidated).toHaveBeenCalledWith({ queryKey: customerKeys.money(USER) });
  });
  expect(await topupStore.list(USER)).toEqual([]);
  // Finished with, so the next one of the same size is a new payment.
  expect((await intentStore.open(USER, 'add:2000000:card')).key).not.toBe(key);
});

it.each([
  ['still waiting', is('pending')],
  ['no answer', err({ kind: 'network' } as const)],
])('keeps it when there is %s', async (_what, answer) => {
  get.mockResolvedValue(answer);
  const invalidated = await start();
  expect(await topupStore.list(USER)).toHaveLength(1);
  expect(invalidated).not.toHaveBeenCalled();
});

it('leaves one alone while its own page is open, and asks about the others', async () => {
  await topupStore.put(USER, { ...T, id: 't0' });
  const release = holdPayScreen(USER, TOPUP, 't0');
  get.mockResolvedValue(is('pending'));
  await start();
  release();
  expect(get).not.toHaveBeenCalledWith({}, 't0');
});
