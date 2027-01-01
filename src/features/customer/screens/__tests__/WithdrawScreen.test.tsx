import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import * as money from '@/features/customer/api/balanceApi';
import { makeQueryClient, wrapper } from '@/features/customer/hooks/__tests__/customerTestUtils';
import { WithdrawScreen } from '@/features/customer/screens/WithdrawScreen';
import type { CanWithdraw, Withdrawal } from '@/features/customer/schemas/balance';
import { plainKv } from '@/shared/platform/storage';
import { errorFromResponse, type ApiError } from '@/shared/lib/errors';
import { err, ok } from '@/shared/lib/result';

jest.mock('expo-router', () => ({ useIsFocused: () => true }));
jest.mock('@/shared/platform/usePreventCapture');
jest.mock('@/shared/api/instance', () => ({
  api: {},
  clock: { serverNow: () => Date.parse('2026-12-31T13:20:00Z') },
}));
// jest-expo's own stand-in makes no id.
let mockIds = 0;
jest.mock('expo-crypto', () => ({
  randomUUID: () => `00000000-0000-4000-8000-${String(++mockIds).padStart(12, '0')}`,
}));
jest.mock('@/features/customer/api/balanceApi');
jest.mock('@/features/customer/hooks/useProfile', () => ({
  useProfile: () => ({ profile: { name: 'Ada Obi' } }),
}));
jest.mock('@/shared/platform/haptics', () => ({ successHaptic: jest.fn() }));

const api = jest.mocked(money);
const CAN: CanWithdraw = {
  enabled: true,
  amount: 52500,
  to_bank: 52500,
  to_source: [],
  owed: 0,
  min: 1000,
  left_today: 3,
  identity_verified: true,
  bank_usable_from: '2026-12-01T10:00:00Z',
};
const BANK = { bank_name: 'GTBank', account_last4: '4821', usable_from: '2026-12-01T10:00:00Z' };
const sent = (over: Partial<Withdrawal> = {}): Withdrawal => ({
  id: 'w1',
  amount: 52500,
  status: 'sending',
  created_at: '2026-12-31T13:20:00Z',
  parts: [
    {
      destination: 'bank',
      amount: 52500,
      status: 'sending',
      bank_name: 'GTBank',
      source: null,
      last4: '4821',
    },
  ],
  ...over,
});
const answered = (status: number, code: string, error = 'Said by the server.'): ApiError =>
  errorFromResponse(status, { code, error }, { get: () => null });

function answers(can: Partial<CanWithdraw> = {}) {
  api.withdrawOptions.mockResolvedValue(ok({ ...CAN, ...can }));
  api.getBankAccount.mockResolvedValue(ok(BANK));
  api.getBalance.mockResolvedValue(
    ok({
      balance: 52500,
      locked: false,
      known: { spendable: 52500, on_hold: 0, owed: 0 },
      vendor: false,
    }),
  );
}

async function open() {
  const h = {
    onBack: jest.fn(),
    onDone: jest.fn(),
    onDetails: jest.fn(),
    onBank: jest.fn(),
    onHelp: jest.fn(),
    onSignIn: jest.fn(),
  };
  const view = await render(<WithdrawScreen userId="u1" {...h} />, {
    wrapper: wrapper(makeQueryClient()),
  });
  return { ...h, view };
}
const press = async (name: string) => {
  await fireEvent.press(await screen.findByRole('button', { name }));
};
const keysSent = () => api.withdraw.mock.calls.map(([, asked]) => asked.key);

beforeEach(async () => {
  jest.restoreAllMocks();
  jest.clearAllMocks();
  await plainKv.delete('bh.intents');
  answers();
});

it('sends everything to the bank once they confirm, and says it is on its way', async () => {
  api.withdraw.mockResolvedValue(ok(sent()));
  const h = await open();
  await press('Continue');
  expect(await screen.findByText('Send ₦52,500 to GTBank ••••4821?')).toBeTruthy();
  expect(api.withdraw).not.toHaveBeenCalled();
  await press('Send ₦52,500');
  expect(await screen.findByText('It’s on its way, Ada')).toBeTruthy();
  expect(api.withdraw).toHaveBeenCalledWith(
    {},
    { amount: 52500, toBank: 52500, key: expect.stringMatching(/^.{8,}$/) as string },
  );
  await press('See the details');
  expect(h.onDetails).toHaveBeenCalledWith('w1');
});

it('shows each place when some goes back to a card', async () => {
  answers({ to_bank: 30000, to_source: [{ amount: 22500, source: 'card', last4: '4081' }] });
  await open();
  expect(await screen.findByText('Your card ••••4081')).toBeTruthy();
  await press('Continue');
  expect(await screen.findByText('It goes to two places')).toBeTruthy();
  expect(screen.getByText('₦22,500 back to your card ••••4081')).toBeTruthy();
});

it('says what is wrong with the amount, and won’t go on', async () => {
  await open();
  const field = await screen.findByLabelText('Amount in naira');
  await fireEvent.changeText(field, '60000');
  expect(screen.getByRole('button', { name: 'Continue' })).toBeDisabled();
  await fireEvent.changeText(field, '500');
  expect(await screen.findByText('The least you can withdraw is ₦1,000')).toBeTruthy();
  await press('Withdraw all ₦52,500');
  expect(screen.getByRole('button', { name: 'Continue' })).toBeEnabled();
});

it('sends once however often it is tapped', async () => {
  let answer: (v: Awaited<ReturnType<typeof money.withdraw>>) => void = () => undefined;
  api.withdraw.mockReturnValue(
    new Promise((r) => {
      answer = r;
    }),
  );
  await open();
  await press('Continue');
  const send = await screen.findByRole('button', { name: 'Send ₦52,500' });
  await fireEvent.press(send);
  await fireEvent.press(send);
  await waitFor(() => {
    expect(api.withdraw).toHaveBeenCalledTimes(1);
  });
  await act(async () => {
    answer(ok(sent()));
    await Promise.resolve();
  });
  expect(api.withdraw).toHaveBeenCalledTimes(1);
});

it('after a lost answer never says it failed, and tries again with the same key', async () => {
  api.withdraw.mockResolvedValueOnce(err({ kind: 'timeout' }));
  await open();
  await press('Continue');
  await press('Send ₦52,500');
  expect(await screen.findByText('We don’t know yet if it went through')).toBeTruthy();
  api.withdraw.mockResolvedValueOnce(ok(sent()));
  await press('Try again');
  expect(await screen.findByText('It’s on its way, Ada')).toBeTruthy();
  expect(new Set(keysSent()).size).toBe(1);
});

it('keeps saying it isn’t sure when the wallet is read again and is empty', async () => {
  api.withdraw.mockResolvedValueOnce(err({ kind: 'timeout' }));
  const h = await open();
  await press('Continue');
  answers({ amount: 0, to_bank: 0 });
  await press('Send ₦52,500');
  await waitFor(() => {
    expect(screen.queryByRole('button', { name: 'Continue' })).toBeNull();
  });
  expect(screen.getByText('We don’t know yet if it went through')).toBeTruthy();
  await press('Check my wallet');
  await waitFor(() => {
    expect(h.onDone).toHaveBeenCalledTimes(1);
  });
});

it('uses the same key after the app was closed, and says it was already sent', async () => {
  api.withdraw.mockResolvedValueOnce(err({ kind: 'network' }));
  const first = await open();
  await press('Continue');
  await press('Send ₦52,500');
  await screen.findByText('We don’t know yet if it went through');
  await first.view.unmount();

  api.withdraw.mockResolvedValueOnce(ok(sent({ created_at: '2026-12-31T12:00:00Z' })));
  await open();
  await press('Continue');
  await press('Send ₦52,500');
  expect(await screen.findByText('You already sent this, Ada')).toBeTruthy();
  expect(new Set(keysSent()).size).toBe(1);
});

it('a lost answer, then another amount: says the first may have gone, before anything is sent', async () => {
  api.withdraw.mockResolvedValueOnce(err({ kind: 'timeout' }));
  const first = await open();
  await fireEvent.changeText(await screen.findByLabelText('Amount in naira'), '30000');
  await press('Continue');
  await press('Send ₦30,000');
  await screen.findByText('We don’t know yet if it went through');
  await first.view.unmount();

  const h = await open();
  await fireEvent.changeText(await screen.findByLabelText('Amount in naira'), '20000');
  await press('Continue');
  expect(await screen.findByText('An earlier withdrawal may have gone through')).toBeTruthy();
  expect(screen.getByText(/You asked for ₦30,000 and we never heard back/)).toBeTruthy();
  expect(api.withdraw).toHaveBeenCalledTimes(1);
  await press('Check my wallet');
  await waitFor(() => {
    expect(h.onDone).toHaveBeenCalledTimes(1);
  });
  expect(api.withdraw).toHaveBeenCalledTimes(1);
});

it('sends nothing when the key can’t be kept on the phone', async () => {
  jest.spyOn(plainKv, 'set').mockRejectedValue(new Error('disk full'));
  await open();
  await press('Continue');
  await press('Send ₦52,500');
  expect(await screen.findByText('We didn’t send it')).toBeTruthy();
  expect(api.withdraw).not.toHaveBeenCalled();
});

it('shows a refusal in the server’s words, and a new try gets a new key', async () => {
  api.withdraw.mockResolvedValueOnce(err(answered(409, 'daily_limit', 'You’ve reached 3 today.')));
  await open();
  await press('Continue');
  await press('Send ₦52,500');
  expect(await screen.findByText('We didn’t send it')).toBeTruthy();
  expect(screen.getByText('You’ve reached 3 today.')).toBeTruthy();
  api.withdraw.mockResolvedValueOnce(ok(sent()));
  await press('Continue');
  await press('Send ₦52,500');
  await screen.findByText('It’s on its way, Ada');
  expect(new Set(keysSent()).size).toBe(2);
});

it('a refusal after a lost answer doesn’t say nothing was sent', async () => {
  api.withdraw.mockResolvedValueOnce(err({ kind: 'timeout' }));
  api.withdraw.mockResolvedValueOnce(err(answered(409, 'insufficient_balance', 'Not enough.')));
  await open();
  await press('Continue');
  await press('Send ₦52,500');
  await press('Try again');
  expect(await screen.findByText('This try wasn’t sent')).toBeTruthy();
  expect(screen.queryByText('We didn’t send it')).toBeNull();
});

it('asks again with the new split when it changed', async () => {
  api.withdraw.mockResolvedValueOnce(err(answered(409, 'split_changed')));
  await open();
  await press('Continue');
  answers({ to_bank: 30000, to_source: [{ amount: 22500, source: 'card', last4: '4081' }] });
  await press('Send ₦52,500');
  expect(
    await screen.findByText('Where this money goes has changed. Check it, then send.'),
  ).toBeTruthy();
  api.withdraw.mockResolvedValueOnce(ok(sent()));
  await press('Send ₦52,500');
  await waitFor(() => {
    expect(api.withdraw).toHaveBeenLastCalledWith(
      {},
      expect.objectContaining({ amount: 52500, toBank: 30000 }),
    );
  });
});

it('says withdrawals aren’t open, and asks for nothing', async () => {
  answers({ enabled: false, identity_verified: false, bank_usable_from: null });
  await open();
  expect(await screen.findByText('Withdrawals aren’t open yet')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Continue' })).toBeNull();
});

it('asks for the bank account first when there is none', async () => {
  answers({ bank_usable_from: null });
  api.getBankAccount.mockResolvedValue(ok(null));
  await open();
  expect(await screen.findByText('Where should we send your ₦52,500?')).toBeTruthy();
});

it('offers another try when it can’t be read, without a wrong amount', async () => {
  api.withdrawOptions.mockResolvedValue(err({ kind: 'network' }));
  await open();
  expect(await screen.findByText('We can’t reach your wallet, Ada')).toBeTruthy();
  answers();
  await press('Try again');
  expect(await screen.findByRole('button', { name: 'Continue' })).toBeTruthy();
});
