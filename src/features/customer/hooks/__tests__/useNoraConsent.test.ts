import { act, renderHook, waitFor } from '@testing-library/react-native';

import { useNoraConsent } from '@/features/customer/hooks/useNoraConsent';
import { plainKv } from '@/shared/platform/storage';

const mockStore = new Map<string, string>();
jest.mock('@/shared/platform/storage', () => ({
  plainKv: {
    get: jest.fn((k: string) => Promise.resolve(mockStore.get(k) ?? null)),
    set: jest.fn((k: string, v: string) => {
      mockStore.set(k, v);
      return Promise.resolve();
    }),
  },
}));

const open = async (userId = 'u1') => {
  const h = await renderHook(() => useNoraConsent(userId));
  await waitFor(() => {
    expect(h.result.current.agreed).not.toBeNull();
  });
  return h.result;
};

it('asks once per account, and remembers', async () => {
  const first = await open();
  expect(first.current.agreed).toBe(false);
  await act(() => {
    first.current.agree();
  });
  expect(first.current.agreed).toBe(true);
  expect((await open()).current.agreed).toBe(true);
  expect((await open('u2')).current.agreed).toBe(false);
});

it('a failed read asks; it never counts as agreed', async () => {
  jest.mocked(plainKv.get).mockRejectedValueOnce(new Error('disk'));
  expect((await open()).current.agreed).toBe(false);
});
