import { act, renderHook } from '@testing-library/react-native';

import { useTodayAt } from '@/features/customer/hooks/useSavedWallet';

jest.mock('@/shared/api/instance', () => ({ api: {}, clock: { serverNow: () => mockNow } }));
jest.mock('@/shared/supabase/client', () => ({ supabase: { auth: {} } }));
// 11:59 pm in Lagos on 13 October.
const BEFORE = Date.parse('2026-10-13T22:59:00.000Z');
let mockNow = BEFORE;

afterEach(() => {
  jest.useRealTimers();
});

it('moves to the next day at midnight with the page open and nothing fetched', async () => {
  jest.useFakeTimers();
  const { result } = await renderHook(() => useTodayAt('same'));
  expect(result.current).toBe('2026-10-13');
  mockNow = BEFORE + 60_000;
  await act(async () => {
    await jest.advanceTimersByTimeAsync(60_000);
  });
  expect(result.current).toBe('2026-10-14');
});
