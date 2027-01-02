import { act, renderHook } from '@testing-library/react-native';

import { getCarRequest } from '@/features/customer/api/carRentalApi';
import {
  checkPayment,
  initializePayment,
  payFromWallet,
  verifyPayment,
} from '@/features/customer/api/checkoutApi';
import { getLogistics } from '@/features/customer/api/logisticsApi';
import { getSecurity } from '@/features/customer/api/securityApi';
import { openCheckout } from '@/features/customer/hooks/checkoutBrowser';
import { CAR_KIND, LOGISTICS_KIND, SECURITY_KIND } from '@/features/customer/hooks/rfqKinds';
import { useCarPayment, useRfqPayment } from '@/features/customer/hooks/useCarPayment';
import { walletTries } from '@/features/customer/hooks/walletTries';
import { carPayStore } from '@/features/customer/offline/carPayStore';

import { makeQueryClient, wrapper } from './customerTestUtils';

jest.mock('@/features/customer/hooks/checkoutBrowser', () => ({
  openCheckout: jest.fn(() => Promise.resolve({ type: 'cancel' })),
}));
jest.mock('expo-web-browser', () => ({
  WebBrowserResultType: { OPENED: 'opened' },
}));
jest.mock('@/features/customer/api/carRentalApi', () => ({ getCarRequest: jest.fn() }));
jest.mock('@/features/customer/api/logisticsApi', () => ({ getLogistics: jest.fn() }));
jest.mock('@/features/customer/api/securityApi', () => ({ getSecurity: jest.fn() }));
jest.mock('@/features/customer/api/checkoutApi', () => ({
  checkPayment: jest.fn(),
  initializePayment: jest.fn(),
  payFromWallet: jest.fn(),
  verifyPayment: jest.fn(),
}));
jest.mock('@/features/customer/offline/carPayStore', () => ({
  carPayStore: { get: jest.fn(), put: jest.fn(), drop: jest.fn(), generation: () => 0 },
}));
jest.mock('@/shared/api/instance', () => ({ api: {}, clock: { serverNow: () => mockNow } }));
const mockNow = Date.parse('2026-12-01T10:00:00Z');

const URL = 'https://checkout.paystack.com/abc';
const mocked = {
  check: jest.mocked(checkPayment),
  init: jest.mocked(initializePayment),
  wallet: jest.mocked(payFromWallet),
  verify: jest.mocked(verifyPayment),
  get: jest.mocked(getCarRequest),
  browser: jest.mocked(openCheckout),
  store: jest.mocked(carPayStore),
};

const none = { ok: true as const, value: { hasPaid: false as const, hasPending: false as const } };
const pendingAt = (iso: string) => ({
  ok: true as const,
  value: {
    hasPaid: false as const,
    hasPending: true as const,
    payment: { reference: 'old', status: 'pending', created_at: iso },
  },
});

/** Paystack took it, but not the amount or currency we asked for: a person checks it. */
const takenUnmatched = {
  ok: true as const,
  value: { verified: false, status: 'pending', provider_status: 'success' },
};

beforeEach(() => {
  jest.clearAllMocks();
  walletTries.reset();
  mocked.store.get.mockResolvedValue(null);
  mocked.store.put.mockResolvedValue(undefined);
  mocked.store.drop.mockResolvedValue(undefined);
  mocked.init.mockResolvedValue({
    ok: true,
    value: {
      success: true,
      payment: {
        id: 'p1',
        reference: 'ref1',
        amount: 114000,
        base_amount: 114000,
        service_charge_amount: 0,
        service_charge_label: null,
        currency: 'NGN',
        payment_url: URL,
      },
    },
  } as never);
  mocked.verify.mockResolvedValue({ ok: true, value: { verified: true, status: 'completed' } });
  // Reads paid straight away, so `settle` ends at once.
  mocked.get.mockResolvedValue({ ok: true, value: { status: 'paid' } } as never);
});

async function hook() {
  return renderHook(() => useCarPayment('u1', 'r1', false), {
    wrapper: wrapper(makeQueryClient()),
  });
}

it('starts a charge only when nothing is open, saving the reference before the browser opens', async () => {
  mocked.check.mockResolvedValue(none);
  const order: string[] = [];
  mocked.store.put.mockImplementation(() => {
    order.push('saved');
    return Promise.resolve();
  });
  mocked.browser.mockImplementation(() => {
    order.push('browser');
    return Promise.resolve({ type: 'cancel' } as never);
  });
  const { result } = await hook();
  await act(async () => {
    result.current.pay();
    await Promise.resolve();
  });
  expect(mocked.init).toHaveBeenCalledTimes(1);
  expect(order).toEqual(['saved', 'browser']);
  expect(result.current.state).toEqual({ kind: 'paid' });
});

it('never opens a checkout whose reference could not be saved', async () => {
  mocked.check.mockResolvedValue(none);
  mocked.store.put.mockRejectedValue(new Error('disk full'));
  const { result } = await hook();
  await act(async () => {
    result.current.pay();
    await Promise.resolve();
  });
  expect(mocked.browser).not.toHaveBeenCalled();
  expect(result.current.state.kind).toBe('error');
});

it('a recent open payment is checked, never charged again', async () => {
  mocked.check.mockResolvedValue(pendingAt('2026-12-01T09:55:00Z'));
  const { result } = await hook();
  await act(async () => {
    result.current.pay();
    await Promise.resolve();
  });
  expect(mocked.init).not.toHaveBeenCalled();
  expect(mocked.verify).toHaveBeenCalledWith({}, 'old');
});

it('without an answer from check-status, nothing is charged', async () => {
  mocked.check.mockResolvedValue({ ok: false, error: { kind: 'network' } });
  const { result } = await hook();
  await act(async () => {
    result.current.pay();
    await Promise.resolve();
  });
  expect(mocked.init).not.toHaveBeenCalled();
  expect(result.current.state.kind).toBe('error');
});

it('a double tap starts one payment', async () => {
  mocked.check.mockResolvedValue(none);
  const { result } = await hook();
  await act(async () => {
    result.current.pay();
    result.current.pay();
    await Promise.resolve();
  });
  expect(mocked.check).toHaveBeenCalledTimes(1);
  expect(mocked.init).toHaveBeenCalledTimes(1);
});

describe('paymentOpen (before a cancel)', () => {
  it('is clear only when nothing is open', async () => {
    mocked.check.mockResolvedValue(none);
    const { result } = await hook();
    await expect(result.current.paymentOpen()).resolves.toBe('clear');
  });

  it('an older open payment still clearing counts as open', async () => {
    mocked.check.mockResolvedValue(pendingAt('2026-12-01T09:00:00Z'));
    mocked.verify.mockResolvedValue({
      ok: true,
      value: { verified: false, status: 'pending', provider_status: 'processing' },
    });
    const { result } = await hook();
    await expect(result.current.paymentOpen()).resolves.toBe('open');
  });

  it('an older payment that was taken but not matched is told apart from one still clearing', async () => {
    mocked.check.mockResolvedValue(pendingAt('2026-12-01T09:00:00Z'));
    mocked.verify.mockResolvedValue(takenUnmatched);
    const { result } = await hook();
    await act(async () => {
      await expect(result.current.paymentOpen()).resolves.toBe('taken');
    });
    // So the page says it too, with how to reach us.
    expect(result.current.state).toEqual({ kind: 'notYet', taken: true });
  });

  it('a recent one is asked about too, and stays open while nobody knows', async () => {
    mocked.check.mockResolvedValue(pendingAt('2026-12-01T09:55:00Z'));
    const { result } = await hook();
    mocked.verify.mockResolvedValue({ ok: false, error: { kind: 'timeout' } });
    await expect(result.current.paymentOpen()).resolves.toBe('open');
    mocked.verify.mockResolvedValue({
      ok: true,
      value: { verified: false, status: 'pending', provider_status: 'abandoned' },
    });
    await expect(result.current.paymentOpen()).resolves.toBe('open');
    mocked.verify.mockResolvedValue(takenUnmatched);
    await act(async () => {
      await expect(result.current.paymentOpen()).resolves.toBe('taken');
    });
  });

  const says = (value: object) =>
    ({ ok: true, value: { verified: false, status: 'pending', ...value } }) as never;

  it('an older one nobody could ask Paystack about is unknown, never clear', async () => {
    mocked.check.mockResolvedValue(pendingAt('2026-12-01T09:00:00Z'));
    mocked.verify.mockResolvedValue(says({ provider_status: null, error: 'API error: 503' }));
    const { result } = await hook();
    await expect(result.current.paymentOpen()).resolves.toBe('unknown');
  });

  it.each([
    ['a page never opened', { provider_status: null, error: 'Transaction reference not found' }],
    ['a page they left', { provider_status: 'abandoned' }],
    ['one already sent back', { status: 'refunded', refunded: true }],
  ])('an older one nothing will come of is clear: %s', async (_name, value) => {
    mocked.check.mockResolvedValue(pendingAt('2026-12-01T09:00:00Z'));
    mocked.verify.mockResolvedValue(says(value));
    const { result } = await hook();
    await expect(result.current.paymentOpen()).resolves.toBe('clear');
  });

  it('says unknown when the server cannot answer', async () => {
    mocked.check.mockResolvedValue({ ok: false, error: { kind: 'timeout' } });
    const { result } = await hook();
    await expect(result.current.paymentOpen()).resolves.toBe('unknown');
  });
});

it('a logistics payment is checked and started as logistics, and read back from logistics', async () => {
  mocked.check.mockResolvedValue(none);
  jest.mocked(getLogistics).mockResolvedValue({ ok: true, value: { status: 'paid' } } as never);
  const { result } = await renderHook(() => useRfqPayment(LOGISTICS_KIND, 'u1', 'l1', false), {
    wrapper: wrapper(makeQueryClient()),
  });
  await act(async () => {
    result.current.pay();
    await Promise.resolve();
  });
  expect(mocked.check).toHaveBeenCalledWith({}, 'logistics', 'l1');
  expect(mocked.init).toHaveBeenCalledWith({}, 'logistics', 'l1');
  expect(getLogistics).toHaveBeenCalled();
  expect(mocked.get).not.toHaveBeenCalled();
  expect(result.current.state).toEqual({ kind: 'paid' });
});

it('a security payment is checked and started as security', async () => {
  mocked.check.mockResolvedValue(none);
  jest.mocked(getSecurity).mockResolvedValue({ ok: true, value: { status: 'paid' } } as never);
  const { result } = await renderHook(() => useRfqPayment(SECURITY_KIND, 'u1', 's1', false), {
    wrapper: wrapper(makeQueryClient()),
  });
  await act(async () => {
    result.current.pay();
    await Promise.resolve();
  });
  expect(mocked.check).toHaveBeenCalledWith({}, 'security', 's1');
  expect(mocked.init).toHaveBeenCalledWith({}, 'security', 's1');
  expect(result.current.state).toEqual({ kind: 'paid' });
});

describe('the server guarding the checkout itself (web #254)', () => {
  it('follows a 409 payment_in_progress to that payment instead of an error or a new charge', async () => {
    mocked.check.mockResolvedValue(none);
    mocked.init.mockResolvedValue({
      ok: false,
      error: {
        kind: 'conflict',
        code: 'payment_in_progress',
        body: { payment: { reference: 'open1', provider: 'paystack' } },
      },
    });
    const { result } = await hook();
    await act(async () => {
      result.current.pay();
      await Promise.resolve();
    });
    expect(mocked.browser).not.toHaveBeenCalled();
    expect(mocked.verify).toHaveBeenCalledWith({}, 'open1');
    expect(result.current.state).toEqual({ kind: 'paid' });
  });

  it('a 409 payment_in_progress with no reference says "not confirmed yet", never "try again"', async () => {
    mocked.check.mockResolvedValue(none);
    mocked.init.mockResolvedValue({
      ok: false,
      error: { kind: 'conflict', code: 'payment_in_progress' },
    });
    const { result } = await hook();
    await act(async () => {
      result.current.pay();
      await Promise.resolve();
    });
    expect(result.current.state).toEqual({ kind: 'notYet' });
  });

  it('a payment that landed after the request closed reads as refunded, not unconfirmed', async () => {
    mocked.check.mockResolvedValue(pendingAt('2026-12-01T09:55:00Z'));
    mocked.verify.mockResolvedValue({
      ok: true,
      value: { verified: false, refunded: true, status: 'refunded' },
    });
    mocked.get.mockResolvedValue({ ok: true, value: { status: 'cancelled' } } as never);
    const { result } = await hook();
    await act(async () => {
      result.current.pay();
      await Promise.resolve();
    });
    expect(result.current.state).toEqual({ kind: 'refunded' });
    expect(mocked.store.drop.mock.calls).toHaveLength(1);
  });
});

describe('from the wallet', () => {
  const walletPaid = (status: string) => ({
    ok: true as const,
    value: { success: true as const, payment: { reference: 'W1', status } },
  });
  const press = async (
    result: { current: ReturnType<typeof useCarPayment> },
    how: 'wallet' | 'card' = 'wallet',
  ) => {
    await act(async () => {
      if (how === 'wallet') result.current.payWithWallet(114000);
      else result.current.pay();
      await Promise.resolve();
    });
  };
  beforeEach(() => {
    mocked.check.mockResolvedValue(none);
    mocked.wallet.mockResolvedValue(walletPaid('completed'));
  });

  it.each([
    [CAR_KIND, 'car_rental'],
    [LOGISTICS_KIND, 'logistics'],
    [SECURITY_KIND, 'security'],
  ] as const)(
    '$requestType: one request, then paid once the server says so',
    async (kind, type) => {
      const paidRow = { ok: true, value: { status: 'paid' } } as never;
      jest.mocked(getLogistics).mockResolvedValue(paidRow);
      jest.mocked(getSecurity).mockResolvedValue(paidRow);
      const { result } = await renderHook(
        () => useRfqPayment(kind as typeof CAR_KIND, 'u1', 'r1', true),
        { wrapper: wrapper(makeQueryClient()) },
      );
      await press(result);
      expect(mocked.wallet.mock.calls).toEqual([[{}, type, 'r1', 114000]]);
      expect(mocked.browser).not.toHaveBeenCalled();
      expect(mocked.store.put.mock.calls).toEqual([
        ['u1', `${type}:r1`, expect.objectContaining({ reference: 'W1', url: '' }), 0],
      ]);
      expect(result.current.state).toEqual({ kind: 'paid' });
    },
  );

  it('a lost answer isn’t a failure; the same request goes again and it is paid once', async () => {
    mocked.wallet.mockResolvedValueOnce({ ok: false, error: { kind: 'timeout' } });
    const { result } = await hook();
    await press(result);
    expect(result.current.unsure).toBe(true);
    expect(result.current.state).toMatchObject({
      kind: 'error',
      words: expect.stringMatching(/won’t be charged twice/) as string,
    });
    await press(result);
    expect(mocked.wallet.mock.calls[1]).toEqual(mocked.wallet.mock.calls[0]);
    expect(result.current).toMatchObject({ unsure: false, state: { kind: 'paid' } });
  });

  it('after a lost answer that took the money, the card finds it and charges nothing', async () => {
    mocked.wallet.mockResolvedValueOnce({ ok: false, error: { kind: 'network' } });
    const { result } = await hook();
    await press(result);
    mocked.check.mockResolvedValue({
      ok: true,
      value: {
        hasPaid: true,
        payment: { reference: 'W1', status: 'completed', created_at: '', provider: 'wallet' },
      },
    });
    await press(result, 'card');
    expect(mocked.init).not.toHaveBeenCalled();
    expect(result.current.state).toEqual({ kind: 'paid' });
  });

  it('sent back: says it is in the wallet', async () => {
    mocked.verify.mockResolvedValue({
      ok: true,
      value: { verified: false, status: 'refunded', refunded: true },
    });
    mocked.wallet.mockResolvedValue(walletPaid('processing'));
    const { result } = await hook();
    await press(result);
    expect(result.current.state).toEqual({ kind: 'refunded', wallet: 'back' });
  });

  it('nothing is sent when an earlier payment can’t be checked', async () => {
    mocked.check.mockResolvedValue(pendingAt('2026-12-01T09:55:00Z'));
    mocked.verify.mockResolvedValue({ ok: false, error: { kind: 'network' } });
    const { result } = await hook();
    await press(result);
    expect(mocked.wallet).not.toHaveBeenCalled();
    expect(result.current.state).toMatchObject({
      words: expect.stringMatching(/Nothing was taken/) as string,
    });
  });
});

it.each(['pay', 'payWithWallet'] as const)(
  'an older payment that was taken but not matched: %s checks it and charges nothing',
  async (how) => {
    mocked.check.mockResolvedValue(pendingAt('2026-12-01T09:00:00Z'));
    mocked.verify.mockResolvedValue(takenUnmatched);
    const { result } = await hook();
    await act(async () => {
      result.current[how](114000);
      await Promise.resolve();
    });
    expect(mocked.verify).toHaveBeenLastCalledWith({}, 'old');
    expect(mocked.init).not.toHaveBeenCalled();
    expect(mocked.wallet).not.toHaveBeenCalled();
  },
);

it('taken but not matched: the page says our team is checking it, not "check in a minute"', async () => {
  jest.useFakeTimers();
  mocked.check.mockResolvedValue(pendingAt('2026-12-01T09:00:00Z'));
  mocked.verify.mockResolvedValue(takenUnmatched);
  mocked.get.mockResolvedValue({ ok: true, value: { status: 'matched' } } as never);
  const { result } = await hook();
  await act(async () => {
    result.current.pay();
    await jest.advanceTimersByTimeAsync(30_000);
  });
  expect(result.current.state).toEqual({ kind: 'notYet', taken: true });
  jest.useRealTimers();
});

it('closing Paystack without paying gives Pay and Cancel back, and keeps that page to reopen', async () => {
  jest.useFakeTimers();
  mocked.check.mockResolvedValue(none);
  mocked.verify.mockResolvedValue({
    ok: true,
    value: { verified: false, status: 'pending', provider_status: 'abandoned' },
  });
  mocked.get.mockResolvedValue({ ok: true, value: { status: 'matched' } } as never);
  mocked.store.put.mockImplementation((_u, _k, entry) => {
    mocked.store.get.mockResolvedValue(entry);
    return Promise.resolve();
  });
  const { result } = await hook();
  await act(async () => {
    result.current.pay();
    await jest.advanceTimersByTimeAsync(30_000);
  });
  expect(mocked.browser).toHaveBeenCalledTimes(1);
  expect(result.current.state).toEqual({ kind: 'idle' });
  expect(mocked.store.drop.mock.calls).toEqual([]);
  jest.useRealTimers();
});

describe('a payment opened somewhere else and not paid yet', () => {
  const inProgress = {
    ok: false as const,
    error: {
      kind: 'conflict' as const,
      code: 'payment_in_progress',
      body: { payment: { reference: 'old', provider: 'nowpayments' } },
    },
  };
  const end = async () => {
    jest.useFakeTimers();
    mocked.get.mockResolvedValue({ ok: true, value: { status: 'matched' } } as never);
    const { result } = await hook();
    await act(async () => {
      result.current.pay();
      await jest.advanceTimersByTimeAsync(240_000);
    });
    jest.useRealTimers();
    return result.current.state;
  };
  const left = (status: string) =>
    ({ ok: true, value: { verified: false, status, provider_status: 'abandoned' } }) as const;

  it('the server names it: says it isn’t confirmed yet, not a bare Pay button', async () => {
    mocked.check.mockResolvedValue(none);
    mocked.init.mockResolvedValue(inProgress);
    mocked.verify.mockResolvedValue({
      ok: true,
      value: {
        verified: false,
        status: 'pending',
        provider_status: null,
        error: 'Transaction reference not found',
      },
    });
    expect(await end()).toEqual({ kind: 'notYet' });
  });

  it('opened minutes ago: the same', async () => {
    mocked.check.mockResolvedValue(pendingAt('2026-12-01T09:55:00Z'));
    mocked.verify.mockResolvedValue(left('pending'));
    expect(await end()).toEqual({ kind: 'notYet' });
  });

  it('closed by the server since: Pay comes back', async () => {
    mocked.check.mockResolvedValue(pendingAt('2026-12-01T09:55:00Z'));
    mocked.verify.mockResolvedValue(left('failed'));
    expect(await end()).toEqual({ kind: 'idle' });
  });
});

it('no second charge over an older payment nobody could ask Paystack about', async () => {
  mocked.check.mockResolvedValue(pendingAt('2026-12-01T09:00:00Z'));
  mocked.verify.mockResolvedValue({
    ok: true,
    value: { verified: false, status: 'pending', provider_status: null },
  });
  const { result } = await hook();
  await act(async () => {
    result.current.pay();
    await Promise.resolve();
  });
  expect(mocked.init).not.toHaveBeenCalled();
  expect(result.current.state).toMatchObject({
    words: expect.stringMatching(/couldn’t check your earlier payment/) as string,
  });
});

it('an earlier payment nobody can speak for stops the wallet', async () => {
  mocked.check.mockResolvedValue(pendingAt('2026-12-01T09:55:00Z'));
  mocked.verify.mockResolvedValue({
    ok: true,
    value: { verified: false, status: 'pending', provider_status: null },
  });
  const { result } = await hook();
  await act(async () => {
    result.current.payWithWallet(114000);
    await Promise.resolve();
  });
  expect(mocked.wallet).not.toHaveBeenCalled();
  expect(result.current.state).toMatchObject({
    kind: 'error',
    words: expect.stringMatching(/couldn’t check your earlier payment/) as string,
  });
});

describe('they leave while it is being started', () => {
  const held = <T,>() => {
    let give: (v: T) => void = () => undefined;
    const answer = new Promise<T>((resolve) => {
      give = resolve;
    });
    return { answer, give };
  };
  const flush = () =>
    act(async () => {
      for (let i = 0; i < 10; i += 1) await Promise.resolve();
    });

  it('before it is asked for: no payment is started', async () => {
    const h = held<typeof none>();
    mocked.check.mockReturnValue(h.answer);
    const { result, unmount } = await hook();
    await act(() => {
      result.current.pay();
    });
    await unmount();
    h.give(none);
    await flush();
    expect(mocked.init).not.toHaveBeenCalled();
    expect(mocked.browser).not.toHaveBeenCalled();
  });

  it('after it is asked for: kept to settle later, never opened over another page', async () => {
    mocked.check.mockResolvedValue(none);
    const started = await mocked.init({} as never, 'car_rental', 'r1');
    mocked.init.mockClear();
    const h = held<typeof started>();
    mocked.init.mockReturnValue(h.answer);
    const { result, unmount } = await hook();
    await act(() => {
      result.current.pay();
    });
    await flush();
    expect(mocked.init).toHaveBeenCalledTimes(1);
    await unmount();
    h.give(started);
    await flush();
    expect(mocked.store.put.mock.calls).toEqual([
      ['u1', 'car_rental:r1', expect.objectContaining({ reference: 'ref1' }), 0],
    ]);
    expect(mocked.browser).not.toHaveBeenCalled();
  });

  it('a lost wallet answer is remembered when they come back', async () => {
    mocked.check.mockResolvedValue(none);
    mocked.wallet.mockResolvedValueOnce({ ok: false, error: { kind: 'timeout' } });
    const first = await hook();
    await act(() => {
      first.result.current.payWithWallet(114000);
    });
    await flush();
    expect(mocked.wallet).toHaveBeenCalledTimes(1);
    await first.unmount();
    mocked.check.mockResolvedValue({ ok: false, error: { kind: 'network' } });
    const back = await hook();
    expect(back.result.current.unsure).toBe(true);
    // Cancelling now could lose sight of money that was taken.
    mocked.check.mockResolvedValueOnce(none);
    expect(await back.result.current.paymentOpen()).toBe('open');
    await act(() => {
      back.result.current.payWithWallet(114000);
    });
    await flush();
    expect(back.result.current.state).toMatchObject({
      words: expect.stringMatching(/couldn’t tell if this was paid/) as string,
    });
  });

  it('back after a wallet payment that did go through: it finds it by itself, and sends nothing', async () => {
    mocked.check.mockResolvedValue(none);
    mocked.wallet.mockResolvedValueOnce({ ok: false, error: { kind: 'timeout' } });
    const first = await hook();
    await act(() => {
      first.result.current.payWithWallet(114000);
    });
    await flush();
    await first.unmount();
    mocked.check.mockResolvedValue({
      ok: true,
      value: {
        hasPaid: true,
        payment: { reference: 'W1', status: 'completed', created_at: '', provider: 'wallet' },
      },
    });
    const { result } = await renderHook(() => useCarPayment('u1', 'r1', true), {
      wrapper: wrapper(makeQueryClient()),
    });
    await flush();
    expect(result.current.state).toEqual({ kind: 'paid' });
    expect(mocked.wallet).toHaveBeenCalledTimes(1);
    expect(mocked.init).not.toHaveBeenCalled();
  });
});
