import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import * as money from '@/features/customer/api/balanceApi';
import { makeQueryClient, wrapper } from '@/features/customer/hooks/__tests__/customerTestUtils';
import { BankScreen } from '@/features/customer/screens/BankScreen';
import type { BankAccount, CanWithdraw } from '@/features/customer/schemas/balance';
import { errorFromResponse, type ApiError } from '@/shared/lib/errors';
import { err, ok } from '@/shared/lib/result';

jest.mock('expo-router', () => ({ useIsFocused: () => true }));
jest.mock('@/shared/platform/usePreventCapture');
jest.mock('@/shared/api/instance', () => ({
  api: {},
  clock: { serverNow: () => Date.parse('2026-12-31T13:20:00Z') },
}));
jest.mock('@/features/customer/api/balanceApi');
jest.mock('@/features/customer/hooks/useProfile', () => ({
  useProfile: () => ({ profile: { name: 'Ada Obi' } }),
}));

const api = jest.mocked(money);
const BANK: BankAccount = {
  bank_name: 'Guaranty Trust Bank',
  account_last4: '4821',
  usable_from: '2026-12-01T10:00:00Z',
};
const answered = (status: number, code: string): ApiError =>
  errorFromResponse(status, { code }, { get: () => null });

function answers(account: BankAccount | null, can: Partial<CanWithdraw> = {}) {
  api.getBankAccount.mockResolvedValue(ok(account));
  api.listBanks.mockResolvedValue(
    ok([
      { name: 'Access Bank', code: '044' },
      { name: 'Guaranty Trust Bank', code: '058' },
    ]),
  );
  api.withdrawOptions.mockResolvedValue(
    ok({
      enabled: true,
      amount: 52500,
      to_bank: 52500,
      to_source: [],
      owed: 0,
      min: 1000,
      left_today: 3,
      identity_verified: true,
      bank_usable_from: account?.usable_from ?? null,
      ...can,
    }),
  );
}
async function open() {
  const h = { onBack: jest.fn(), onHelp: jest.fn(), onSignIn: jest.fn() };
  await render(<BankScreen userId="u1" {...h} />, { wrapper: wrapper(makeQueryClient()) });
  return h;
}
const press = async (name: string) => {
  await fireEvent.press(await screen.findByRole('button', { name }));
};
async function fill(number = '0123454821') {
  await press('Bank, Choose your bank');
  await fireEvent.changeText(await screen.findByLabelText('Search banks'), 'gtb');
  expect(screen.queryByRole('button', { name: 'Access Bank' })).toBeNull();
  await press('Guaranty Trust Bank');
  await fireEvent.changeText(screen.getByLabelText('Account number'), number);
}

beforeEach(() => {
  jest.clearAllMocks();
  answers(null);
});

it('saves a first account and shows it, with no wait', async () => {
  api.saveBankAccount.mockResolvedValue(ok({ ...BANK, usable_from: '2026-12-31T13:20:00Z' }));
  await open();
  expect(await screen.findByText('Where should we send your ₦52,500?')).toBeTruthy();
  expect(screen.queryByText(/wait 3 days/)).toBeNull();
  await fill();
  answers({ ...BANK, usable_from: '2026-12-31T13:20:00Z' });
  await press('Use this account');
  expect(await screen.findByText('Your bank account is saved')).toBeTruthy();
  expect(screen.getByText('Guaranty Trust Bank ••••4821')).toBeTruthy();
  expect(api.saveBankAccount).toHaveBeenCalledWith(
    {},
    { bankCode: '058', accountNumber: '0123454821' },
  );
  expect(screen.queryByText(/You can withdraw from/)).toBeNull();
});

it('keeps only ten digits, and can’t be sent before there are ten', async () => {
  await open();
  await fill('01234-548');
  expect(screen.getByRole('button', { name: 'Use this account' })).toBeDisabled();
  await fireEvent.changeText(screen.getByLabelText('Account number'), '012345482199');
  expect(screen.getByLabelText('Account number').props.value).toBe('0123454821');
});

it.each([
  [answered(409, 'name_mismatch'), 'This account isn’t in your name'],
  [answered(400, 'unresolved_account'), 'We can’t find this account'],
  [answered(503, 'banks_unavailable'), 'We can’t check this account yet'],
  [answered(429, 'rate_limited'), 'That’s too many tries for now'],
])('%j says “%s” and keeps what they typed', async (e, words) => {
  api.saveBankAccount.mockResolvedValue(err(e));
  await open();
  await fill();
  await press('Use this account');
  expect(await screen.findByText(words, { exact: false })).toBeTruthy();
  expect(screen.getByLabelText('Account number').props.value).toBe('0123454821');
});

it('after a lost answer looks whether it was saved before asking again', async () => {
  api.saveBankAccount.mockResolvedValue(err({ kind: 'timeout' }));
  await open();
  await fill();
  await press('Use this account');
  expect(await screen.findByText('We couldn’t confirm it was saved')).toBeTruthy();
  answers(BANK);
  await press('Try again');
  expect(await screen.findByText('Your bank account is saved')).toBeTruthy();
});

it('says before a change that withdrawals will wait 3 days, and lets them back out', async () => {
  answers(BANK);
  await open();
  await press('Change');
  expect(await screen.findByText(/After a change, withdrawals wait 3 days/)).toBeTruthy();
  await press('Cancel');
  expect(await screen.findByText('Guaranty Trust Bank ••••4821')).toBeTruthy();
  expect(api.saveBankAccount).not.toHaveBeenCalled();
});

it('shows the wait after a change and who to tell if it wasn’t them', async () => {
  answers({ ...BANK, usable_from: '2027-01-02T10:00:00Z' });
  const h = await open();
  expect(await screen.findByText('You can withdraw from Saturday')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('bank-help'));
  expect(h.onHelp).toHaveBeenCalledTimes(1);
});

it('asks for no account while withdrawals are off, or before we know who they are', async () => {
  answers(null, { enabled: false, identity_verified: false });
  await open();
  expect(await screen.findByText('Withdrawals aren’t open yet')).toBeTruthy();
  expect(screen.queryByLabelText('Account number')).toBeNull();
});

it('sends them to confirm who they are first', async () => {
  answers(null, { identity_verified: false });
  await open();
  expect(await screen.findByText('First, your NIN')).toBeTruthy();
});

it('tries the bank list again when it can’t be read', async () => {
  api.listBanks.mockResolvedValue(err({ kind: 'network' }));
  await open();
  await press('Bank, Choose your bank');
  expect(await screen.findByText('We couldn’t load the banks')).toBeTruthy();
  answers(null);
  await press('Try again');
  await waitFor(() => {
    expect(screen.getByRole('button', { name: 'Access Bank' })).toBeTruthy();
  });
});
