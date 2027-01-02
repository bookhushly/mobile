import { act, renderHook } from '@testing-library/react-native';

import {
  checkPayment,
  initializePayment,
  payFromWallet,
  paymentState,
  verifyPayment,
} from '@/features/customer/api/checkoutApi';
import { usePayment, type PayKind } from '@/features/customer/hooks/usePayment';
import { walletTries } from '@/features/customer/hooks/walletTries';
import { checkoutStore } from '@/features/customer/offline/checkoutStore';
import type {
  CheckStatus,
  PaymentState,
  Verified,
  WalletPaid,
} from '@/features/customer/schemas/checkout';
import { errorFromResponse, type ApiError } from '@/shared/lib/errors';
import { err, ok } from '@/shared/lib/result';

import { makeQueryClient, USER, wrapper } from './customerTestUtils';

jest.mock('@/shared/api/instance', () => ({ api: {}, clock: { serverNow: () => Date.now() } }));
jest.mock('@/features/customer/api/checkoutApi', () => ({
  checkPayment: jest.fn(),
  initializePayment: jest.fn(),
  payFromWallet: jest.fn(),
  verifyPayment: jest.fn(),
  paymentState: jest.fn(),
}));
jest.mock('@/features/customer/api/bookingActionsApi', () => ({ cancelBooking: jest.fn() }));
jest.mock('@/shared/platform/storage', () => ({
  plainKv: jest.requireActual<typeof import('@/shared/lib/kv')>('@/shared/lib/kv').memoryKv(),
}));
jest.mock('@/features/customer/hooks/checkoutBrowser', () => ({ openCheckout: jest.fn() }));
jest.mock('expo-web-browser', () => ({ WebBrowserResultType: { OPENED: 'opened' } }));

const check = jest.mocked(checkPayment);
const payIt = jest.mocked(payFromWallet);
const verify = jest.mocked(verifyPayment);
const poll = jest.mocked(paymentState);

const NOW = Date.parse('2026-12-31T12:00:00Z');
const MIN = 60_000;
const none = ok<CheckStatus>({ hasPaid: false, hasPending: false });
const hasPaid = (provider: string) =>
  ok<CheckStatus>({
    hasPaid: true,
    payment: { reference: 'W1', status: 'completed', created_at: '2026-12-31T12:00:00Z', provider },
  });
const pending = ok<CheckStatus>({
  hasPaid: false,
  hasPending: true,
  payment: { reference: 'card1', status: 'pending', created_at: '2026-12-31T11:58:00Z' },
});
const paid = (status = 'completed') =>
  ok<WalletPaid>({ success: true, payment: { reference: 'W1', status } });
const says = (status: number, code: string, more: object = {}) =>
  err<ApiError>(
    errorFromResponse(status, { code, error: 'The reason.', ...more }, { get: () => null }),
  );
const verified = (v: Partial<Verified>) =>
  ok<Verified>({ verified: false, status: 'pending', ...v });
const polled = (status: string, fulfilled = false) =>
  ok<PaymentState>({
    payment: { reference: 'W1', status, fulfilled, request_type: 'hotel' },
    request: null,
  });

beforeEach(async () => {
  jest.useFakeTimers({ now: NOW });
  jest.clearAllMocks();
  check.mockResolvedValue(none);
  payIt.mockResolvedValue(paid());
  verify.mockResolvedValue(verified({}));
  poll.mockResolvedValue(polled('completed', true));
  await checkoutStore.wipe();
  walletTries.reset();
});
afterEach(() => {
  jest.useRealTimers();
});

const wait = (ms = 0) =>
  act(async () => {
    await jest.advanceTimersByTimeAsync(ms);
  });
async function setup(kind: PayKind = 'hotel', createdAt = NOW - MIN) {
  const h = await renderHook(
    () =>
      usePayment(USER, kind, 'b1', {
        createdAt: new Date(createdAt).toISOString(),
        email: 'ada@example.com',
        title: 'Lagoon House',
        total: 44500,
        rowState: 'unpaid',
        fromSelect: true,
      }),
    { wrapper: wrapper(makeQueryClient()) },
  );
  await wait();
  const press = async (what: 'pay' | 'again') => {
    await act(() => {
      if (what === 'pay') h.result.current.payWithWallet(44500);
      else h.result.current.checkAgain();
    });
    await wait();
  };
  return { ...h, press };
}

it.each(['hotel', 'apartment', 'event'] as const)(
  '%s: one tap sends one request with the total on screen, and Done waits for the server',
  async (kind) => {
    const { result, press } = await setup(kind);
    await act(() => {
      result.current.payWithWallet(44500);
      result.current.payWithWallet(44500);
    });
    await wait();
    expect(payIt.mock.calls).toEqual([[{}, kind, 'b1', 44500]]);
    expect(result.current.fromWallet).toBe(true);
    await wait(10);
    expect(poll).toHaveBeenCalledWith({}, 'W1');
    expect(result.current.state).toEqual({ step: 'done', reference: 'W1' });
    await press('pay');
    expect(payIt).toHaveBeenCalledTimes(1);
    expect(initializePayment).not.toHaveBeenCalled();
    expect(await checkoutStore.get(USER, kind, 'b1')).toBeNull();
  },
);

it('taken but not confirmed yet: verify finishes it, and it is kept for the next start', async () => {
  payIt.mockResolvedValue(paid('processing'));
  verify.mockReturnValue(new Promise(() => undefined));
  const { result, press } = await setup();
  await press('pay');
  expect(result.current.state).toMatchObject({ step: 'checking', reference: 'W1', verify: true });
  expect(verify).toHaveBeenCalledWith({}, 'W1');
  const kept = await checkoutStore.get(USER, 'hotel', 'b1');
  expect(kept?.payment).toMatchObject({ reference: 'W1', paymentUrl: '' });
});

it('a lost answer sends the same request again, and ends paid once', async () => {
  payIt.mockResolvedValueOnce(err({ kind: 'timeout' }));
  const { result, press } = await setup();
  await press('pay');
  expect(result.current.state).toMatchObject({ step: 'startError', action: 'tryAgain' });
  expect(result.current.state).toMatchObject({
    words: expect.stringMatching(/won’t be charged twice/) as string,
  });
  // The hold running out says nothing about the money.
  await wait(30 * MIN);
  expect(result.current.state.step).toBe('startError');
  await press('again');
  expect(payIt.mock.calls[1]).toEqual(payIt.mock.calls[0]);
  await wait(10);
  expect(result.current.state.step).toBe('done');
});

it('a lost answer that did take the money is found, and never sent again', async () => {
  payIt.mockResolvedValueOnce(err({ kind: 'network' }));
  const { result, press } = await setup();
  await press('pay');
  check.mockResolvedValue(hasPaid('wallet'));
  verify.mockResolvedValue(verified({ verified: true, status: 'completed' }));
  await press('again');
  await wait(3000);
  expect(payIt).toHaveBeenCalledTimes(1);
  expect(result.current.fromWallet).toBe(true);
  expect(result.current.state.step).toBe('done');
});

it('says nothing was taken only when nothing could have been', async () => {
  check.mockResolvedValue(err({ kind: 'network' }));
  const { result, press } = await setup();
  await press('pay');
  expect(payIt).not.toHaveBeenCalled();
  expect(result.current.state).toMatchObject({
    words: expect.stringMatching(/Nothing was taken/) as string,
  });
  check.mockResolvedValue(none);
  payIt.mockResolvedValue(err({ kind: 'timeout' }));
  await press('again');
  check.mockResolvedValue(err({ kind: 'network' }));
  await press('again');
  expect(result.current.state).toMatchObject({
    words: expect.not.stringMatching(/Nothing was taken/) as string,
  });
});

it('a card payment still going through: nothing is sent, and it says why', async () => {
  check.mockResolvedValue(pending);
  verify.mockResolvedValue(verified({ provider_status: 'ongoing' }));
  const { result, press } = await setup();
  await press('pay');
  expect(payIt).not.toHaveBeenCalled();
  expect(result.current.state).toEqual({ step: 'review' });
  expect(result.current.providerPending).toBe(true);
  expect(result.current.notice).toMatch(/still going through/);
});

it('a card payment that was taken but not matched stops the wallet', async () => {
  check.mockResolvedValue(pending);
  verify.mockResolvedValue(verified({ provider_status: 'success' }));
  const { result, press } = await setup();
  await press('pay');
  expect(payIt).not.toHaveBeenCalled();
  expect(result.current.state).toEqual({ step: 'review' });
  expect(result.current.providerPending).toBe(true);
  expect(result.current.taken).toBe(true);
  expect(result.current.notice).toMatch(/Our team is checking it/);
});

it('a card payment they gave up on doesn’t stop the wallet', async () => {
  check.mockResolvedValue(pending);
  verify.mockResolvedValue(verified({ provider_status: 'abandoned' }));
  const { press } = await setup();
  await press('pay');
  expect(payIt).toHaveBeenCalledTimes(1);
});

it('not sure about an earlier card payment: nothing is sent', async () => {
  check.mockResolvedValue(pending);
  verify.mockResolvedValue(err({ kind: 'network' }));
  const { result, press } = await setup();
  await press('pay');
  expect(payIt).not.toHaveBeenCalled();
  expect(result.current.state.step).toBe('startError');
});

it('sent back while paying: it ends there and stops asking', async () => {
  payIt.mockResolvedValue(ok({ success: false, refunded: true, status: 'refund_pending' }));
  const { result, press } = await setup();
  await press('pay');
  await wait(MIN);
  expect(result.current.state).toEqual({ step: 'refunded', pending: true });
  expect(poll).not.toHaveBeenCalled();
});

it('sent back while it was being checked: the same ending', async () => {
  poll.mockResolvedValue(polled('refunded'));
  const { result, press } = await setup();
  await press('pay');
  await wait(MIN);
  expect(result.current.state).toEqual({ step: 'refunded', pending: false });
  expect(poll).toHaveBeenCalledTimes(1);
});

it('not enough, or a new price: back to the page, and nothing is sent by itself', async () => {
  payIt.mockResolvedValue(says(402, 'insufficient_balance', { short_by: 8000 }));
  const { result, press } = await setup();
  await press('pay');
  expect(result.current.state.step).toBe('review');
  expect(result.current.notice).toMatch(/₦8,000 short/);
  expect(result.current.repriced).toBe(false);
  payIt.mockResolvedValue(says(409, 'price_changed'));
  await press('pay');
  expect(result.current.notice).toMatch(/price has changed/);
  expect(result.current.repriced).toBe(true);
  await wait(MIN);
  expect(payIt).toHaveBeenCalledTimes(2);
});

it('refused: back to the page with the reason, where the card still works', async () => {
  payIt.mockResolvedValue(says(409, 'event_ended'));
  const { result, press } = await setup('event');
  await press('pay');
  expect(result.current.state).toEqual({ step: 'review' });
  expect(result.current.notice).toBe('The reason. Nothing was taken.');
});

it('the hold ended before the tap: nothing is sent', async () => {
  const { result, press } = await setup('hotel', NOW - 24 * MIN);
  jest.setSystemTime(NOW + 2 * MIN);
  await press('pay');
  expect(result.current.state).toEqual({ step: 'holdEnded' });
  expect(payIt).not.toHaveBeenCalled();
});

it('back later and paying by card: the wallet payment is found, finished, and called one', async () => {
  check.mockResolvedValue(hasPaid('wallet'));
  verify.mockReturnValue(new Promise(() => undefined));
  const { result } = await setup();
  await act(() => {
    result.current.pay();
  });
  await wait();
  expect(verify).toHaveBeenCalledWith({}, 'W1');
  expect(result.current.fromWallet).toBe(true);
  expect(initializePayment).not.toHaveBeenCalled();
});

it.each([null, undefined])(
  'an earlier payment nobody can speak for (%s) stops the wallet while it is recent',
  async (provider_status) => {
    check.mockResolvedValue(pending);
    verify.mockResolvedValue(verified({ provider_status }));
    const { result, press } = await setup();
    await press('pay');
    expect(payIt).not.toHaveBeenCalled();
    expect(result.current.state).toEqual({ step: 'review' });
    expect(result.current.notice).toMatch(/couldn’t check your earlier payment/);
    // Old enough that it can't be paid any more.
    jest.setSystemTime(NOW + 14 * MIN);
    await press('pay');
    expect(payIt).toHaveBeenCalledTimes(1);
  },
);

it('a lost answer is remembered after they leave the page and come back', async () => {
  payIt.mockResolvedValueOnce(err({ kind: 'timeout' }));
  const first = await setup();
  await first.press('pay');
  await first.unmount();
  const back = await setup();
  check.mockResolvedValue(err({ kind: 'network' }));
  await back.press('pay');
  expect(payIt).toHaveBeenCalledTimes(1);
  expect(back.result.current.state).toMatchObject({
    words: expect.stringMatching(/couldn’t tell if this was paid/) as string,
  });
});

it('back while it is still being sent: the card waits for its answer, and finds it', async () => {
  let answer: (v: Awaited<ReturnType<typeof payFromWallet>>) => void = () => undefined;
  payIt.mockReturnValueOnce(
    new Promise((resolve) => {
      answer = resolve;
    }),
  );
  const first = await setup();
  await first.press('pay');
  await first.unmount();
  const back = await setup();
  check.mockClear();
  await act(() => {
    back.result.current.pay();
  });
  await wait(1000);
  expect(check).not.toHaveBeenCalled();
  check.mockResolvedValue(hasPaid('wallet'));
  answer(paid());
  await wait(10);
  expect(check).toHaveBeenCalledTimes(1);
  expect(initializePayment).not.toHaveBeenCalled();
  expect(back.result.current.fromWallet).toBe(true);
});

it('back after the hold ended, with an answer lost: Pay still works, and asks first', async () => {
  payIt.mockResolvedValueOnce(err({ kind: 'timeout' }));
  const first = await setup();
  await first.press('pay');
  await first.unmount();
  const back = await setup('hotel', NOW - 40 * MIN);
  expect(back.result.current.canPay).toBe(true);
  check.mockResolvedValue(hasPaid('wallet'));
  await back.press('pay');
  expect(payIt).toHaveBeenCalledTimes(1);
  expect(back.result.current.fromWallet).toBe(true);
});
