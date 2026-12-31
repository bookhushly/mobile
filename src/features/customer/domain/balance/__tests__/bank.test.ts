import {
  bankAnswer,
  bankStep,
  isSavedAs,
  matchBanks,
} from '@/features/customer/domain/balance/bank';
import type { CanWithdraw } from '@/features/customer/schemas/balance';
import { errorFromResponse, type ApiError } from '@/shared/lib/errors';

const NOW = Date.parse('2026-12-31T12:00:00Z');
const answered = (status: number, code?: string): ApiError =>
  errorFromResponse(status, code === undefined ? null : { code }, { get: () => null });

it.each<[ApiError, string]>([
  [answered(409, 'name_mismatch'), 'field'],
  [answered(400, 'unresolved_account'), 'field'],
  [answered(400, 'bad_request'), 'field'],
  [answered(403, 'identity_required'), 'identity'],
  [answered(401), 'signed_out'],
  [answered(429), 'stop'],
  [answered(503, 'banks_unavailable'), 'cant_check'],
  [answered(503, 'try_later'), 'cant_check'],
  [answered(503, 'unavailable'), 'cant_check'],
  // It may have been saved.
  [answered(503, 'server_error'), 'look'],
  [{ kind: 'network' }, 'look'],
  [{ kind: 'timeout' }, 'look'],
  [{ kind: 'validation' }, 'look'],
])('%j → %s', (e, kind) => {
  expect(bankAnswer(e, 'GTBank').kind).toBe(kind);
});

it('knows the saved account from the one typed', () => {
  const saved = { bank_name: 'GTBank', account_last4: '4821', usable_from: '' };
  expect(isSavedAs(saved, { bankName: 'GTBank', accountNumber: '0123454821' })).toBe(true);
  expect(isSavedAs(saved, { bankName: 'Access Bank', accountNumber: '0123454821' })).toBe(false);
  expect(isSavedAs(saved, { bankName: 'GTBank', accountNumber: '0123454822' })).toBe(false);
  expect(isSavedAs(null, { bankName: 'GTBank', accountNumber: '0123454821' })).toBe(false);
});

it('finds banks by the names people use', () => {
  const banks = [
    { name: 'Access Bank', code: '044' },
    { name: 'Guaranty Trust Bank', code: '058' },
    { name: 'United Bank For Africa', code: '033' },
  ];
  const names = (q: string) => matchBanks(banks, q).map((b) => b.code);
  expect(names('gtb')).toEqual(['058']);
  expect(names(' UBA ')).toEqual(['033']);
  expect(names('bank')).toEqual(['044', '058', '033']);
  expect(names('')).toHaveLength(3);
  expect(names('zzz')).toEqual([]);
});

it('shows the saved account, a wait after a change, or what comes first', () => {
  const can = (over: Partial<CanWithdraw>) =>
    ({ enabled: true, identity_verified: true, ...over }) as CanWithdraw;
  const account = (hours: number) => ({
    bank_name: 'GTBank',
    account_last4: '4821',
    usable_from: new Date(NOW + hours * 3_600_000).toISOString(),
  });
  expect(bankStep({ account: account(-1), can: can({}), now: NOW })).toEqual({
    show: 'saved',
    state: null,
  });
  expect(bankStep({ account: account(48), can: can({}), now: NOW }).state?.contact).toBe(true);
  expect(bankStep({ account: null, can: can({}), now: NOW }).show).toBe('form');
  expect(bankStep({ account: null, can: undefined, now: NOW }).show).toBe('form');
  const unverified = { identity_verified: false };
  expect(bankStep({ account: null, can: can(unverified), now: NOW }).show).toBe('identity');
  expect(
    bankStep({ account: null, can: can({ ...unverified, enabled: false }), now: NOW }).show,
  ).toBe('stopped');
});
