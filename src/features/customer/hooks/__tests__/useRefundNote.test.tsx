import { act, renderHook, waitFor } from '@testing-library/react-native';

import { fetchCancelQuote } from '@/features/customer/api/bookingActionsApi';
import { useRefundNote } from '@/features/customer/hooks/useRefundNote';

import { makeQueryClient, USER, wrapper } from './customerTestUtils';

let mockNow = 0;
jest.mock('@/shared/api/instance', () => ({ api: {}, clock: { serverNow: () => mockNow } }));
jest.mock('@/features/customer/api/bookingActionsApi', () => ({ fetchCancelQuote: jest.fn() }));

const DEADLINE = Date.parse('2026-10-12T13:00:00.000Z');

afterEach(() => {
  jest.useRealTimers();
});

// The page is still open, and the read at the deadline fails (offline): the answer is unchanged, so
// only the clock can take the promise away. React Compiler keeps a clock read during render.
it('stops promising a full refund once the deadline passes, even when the new read fails', async () => {
  jest.useFakeTimers();
  mockNow = DEADLINE - 30_000;
  jest.mocked(fetchCancelQuote).mockResolvedValueOnce({
    ok: true,
    value: {
      paid: 45000,
      refund: 45000,
      policy: 'flexible',
      fullRefundUntil: '2026-10-12T13:00:00.000Z',
    },
  });
  jest.mocked(fetchCancelQuote).mockRejectedValue(new Error('offline'));
  const { result } = await renderHook(() => useRefundNote(USER, 'hotel', 'b1', true), {
    wrapper: wrapper(makeQueryClient()),
  });
  await waitFor(() => {
    expect(result.current).toMatchObject({ title: 'Full refund until Mon 12 Oct, 2:00 pm' });
  });
  mockNow = DEADLINE + 60_000;
  await act(async () => {
    await jest.advanceTimersByTimeAsync(61_000);
  });
  expect(result.current).toMatchObject({
    title: 'You’ll see what you get back before you cancel',
  });
});
