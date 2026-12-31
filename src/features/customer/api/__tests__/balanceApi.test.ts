import {
  activityEntry,
  activityList,
  addOptions,
  getBalance,
  saveBankAccount,
  withdraw,
  withdrawOptions,
} from '../balanceApi';
import { activityDetail, balanceBody } from '@/features/customer/schemas/balance';

const asked: string[] = [];
const client = {
  request: (path: string) => {
    asked.push(path);
    return Promise.resolve({ ok: false as const, error: { kind: 'network' as const } });
  },
};

it('asks the documented addresses, and sends ids and cursors back encoded', async () => {
  await getBalance(client);
  await activityList(client, null);
  await activityList(client, '2026-12-26T13:15:00+00:00|e/1');
  await activityEntry(client, 'withdrawal:a/b');
  await withdrawOptions(client);
  await addOptions(client);
  expect(asked).toEqual([
    '/api/wallet',
    '/api/wallet/activity',
    '/api/wallet/activity?before=2026-12-26T13%3A15%3A00%2B00%3A00%7Ce%2F1',
    '/api/wallet/activity/withdrawal%3Aa%2Fb',
    '/api/wallet/withdrawals',
    '/api/wallet/topups',
  ]);
});

it('reads a balance; what they can spend stays unknown when the server could not say', () => {
  const data = { balance: '52500.00', is_locked: false, status: 'active', id: 'w1' };
  expect(
    balanceBody.parse({ data, customer: { spendable: 30000, on_hold: 22500, owed: 0 } }),
  ).toEqual({
    balance: 52500,
    locked: false,
    known: { spendable: 30000, on_hold: 22500, owed: 0 },
    vendor: false,
  });
  expect(balanceBody.parse({ data }).vendor).toBe(true); // an approved vendor: no `customer`
  expect(balanceBody.parse({ data, customer: null }).known).toBeNull();
  expect(balanceBody.parse({ data: { ...data, status: 'suspended' } }).locked).toBe(true);
  expect(balanceBody.safeParse({ data: { ...data, balance: null } }).success).toBe(false); // never ₦0
});

it('an entry opens a booking only when it names one of ours', () => {
  const base = {
    id: 'e',
    kind: 'refund',
    title: 'x',
    detail: null,
    photo_url: null,
    poster: false,
    amount: 1,
    status: 'done',
    created_at: '',
    reference: 'r',
    parts: [],
    steps: [{ title: 'Refunded', at: null, state: 'done' }],
  };
  const id = '3f2b8c1e-5d4a-4e6f-9a7b-1c2d3e4f5a6b';
  const booking = (b: unknown) =>
    activityDetail.parse({ data: { ...base, booking: b } }).data.booking;
  expect(booking({ type: 'hotel', id })).toEqual({ type: 'hotel', id });
  expect(booking({ type: 'boat', id })).toBeNull();
  expect(booking({ type: 'hotel', id: '../x' })).toBeNull();
  expect(booking(null)).toBeNull();
});

it('sends money and saves an account in one try each, never repeated by the client', async () => {
  const sent: unknown[] = [];
  const once = {
    request: (path: string, o: object) => {
      sent.push([path, { ...o, schema: undefined, timeoutMs: undefined }]);
      return Promise.resolve({ ok: false as const, error: { kind: 'timeout' as const } });
    },
  };
  await withdraw(once, { amount: 20000, toBank: 12000, key: 'key-00000001' });
  await saveBankAccount(once, { bankCode: '058', accountNumber: '0123454821' });
  // `idempotent` would let the client send them again by itself.
  expect(sent).toEqual([
    [
      '/api/wallet/withdrawals',
      {
        method: 'POST',
        body: { amount: 20000, to_bank: 12000, idempotency_key: 'key-00000001' },
      },
    ],
    [
      '/api/wallet/bank-account',
      { method: 'PUT', body: { bank_code: '058', account_number: '0123454821' } },
    ],
  ]);
});
