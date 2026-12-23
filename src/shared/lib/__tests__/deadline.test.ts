import { withDeadline } from '@/shared/lib/deadline';

beforeEach(() => {
  jest.useFakeTimers();
});
afterEach(() => {
  jest.useRealTimers();
});

it('passes through an answer that comes in time', async () => {
  await expect(withDeadline(Promise.resolve('yes'), 1000, () => 'late')).resolves.toBe('yes');
  expect(jest.getTimerCount()).toBe(0);
});

it('answers the fallback once the deadline passes', async () => {
  const p = withDeadline(new Promise<string>(() => undefined), 1000, () => 'late');
  await jest.advanceTimersByTimeAsync(999);
  let settled = false;
  void p.then(() => {
    settled = true;
  });
  await Promise.resolve();
  expect(settled).toBe(false);
  await jest.advanceTimersByTimeAsync(1);
  await expect(p).resolves.toBe('late');
});

it('passes a rejection through and clears its timer', async () => {
  await expect(withDeadline(Promise.reject(new Error('no')), 1000, () => 'late')).rejects.toThrow(
    'no',
  );
  expect(jest.getTimerCount()).toBe(0);
});
