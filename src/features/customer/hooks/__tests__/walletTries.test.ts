import { walletTries, walletTryKey } from '@/features/customer/hooks/walletTries';
import type { WalletPaid } from '@/features/customer/schemas/checkout';
import type { ApiError } from '@/shared/lib/errors';
import { err, ok, type Result } from '@/shared/lib/result';

const K = walletTryKey('u1', 'hotel', 'b1');
type Answer = Result<WalletPaid, ApiError>;
const answers = (r: Answer) => () => Promise.resolve(r);
const lost: Answer = err({ kind: 'timeout' });
const paid: Answer = ok({ success: true, payment: { reference: 'W1', status: 'completed' } });

beforeEach(() => {
  walletTries.reset();
});
afterEach(() => {
  jest.useRealTimers();
});

it('a lost answer stays unclear until one is clear, for that booking only', async () => {
  await walletTries.send(K, answers(lost));
  expect(walletTries.isUnclear(K)).toBe(true);
  expect(walletTries.isUnclear(walletTryKey('u1', 'hotel', 'b2'))).toBe(false);
  await walletTries.send(K, answers(paid));
  expect(walletTries.isUnclear(K)).toBe(false);
});

it('being signed out says nothing about the try before it', async () => {
  await walletTries.send(K, answers(err({ kind: 'auth' })));
  expect(walletTries.isUnclear(K)).toBe(false);
  await walletTries.send(K, answers(lost));
  await walletTries.send(K, answers(err({ kind: 'auth' })));
  expect(walletTries.isUnclear(K)).toBe(true);
});

it('one that breaks while being sent is unclear, and nothing waits for it', async () => {
  await expect(walletTries.send(K, () => Promise.reject(new Error('gone')))).rejects.toThrow();
  expect(walletTries.isUnclear(K)).toBe(true);
  await walletTries.settled(K);
});

it('waits for one being sent, but not for good', async () => {
  jest.useFakeTimers();
  void walletTries.send(K, () => new Promise<Answer>(() => undefined));
  const done = jest.fn();
  void walletTries.settled(K).then(done);
  await jest.advanceTimersByTimeAsync(59_000);
  expect(done).not.toHaveBeenCalled();
  await jest.advanceTimersByTimeAsync(2_000);
  expect(done).toHaveBeenCalled();
  expect(walletTries.isUnclear(K)).toBe(true);
});
