import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { useScannableEvents } from '@/features/gate/hooks/useScannableEvents';
import { useSendWaiting } from '@/features/gate/hooks/useSendWaiting';
import { sendWaiting } from '@/features/gate/offline/sendWaiting';

jest.mock('@/shared/supabase/scannerDb', () => ({ scannerDb: {} }));
jest.mock('@/shared/monitoring', () => ({ captureException: jest.fn() }));
jest.mock('@/features/gate/offline/sendWaiting', () => ({
  sendWaiting: jest.fn(() => Promise.resolve()),
}));

const send = jest.mocked(sendWaiting);

beforeEach(() => {
  send.mockClear();
});
afterEach(() => {
  onlineManager.setOnline(true);
});

it('with no signal the list says it failed, so the saved lists can show: never loading forever', async () => {
  onlineManager.setOnline(false);
  const client = new QueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  const { result } = await renderHook(() => useScannableEvents('u1'), { wrapper });
  expect(result.current.state).toEqual({ status: 'error' });
  client.clear();
});

it('unsent admissions go when the list opens, and again when the connection is back', async () => {
  onlineManager.setOnline(false);
  const { rerender } = await renderHook(
    (p: { focused: boolean }) => {
      useSendWaiting('u1', p.focused);
    },
    { initialProps: { focused: true } },
  );
  expect(send).not.toHaveBeenCalled();
  await act(() => {
    onlineManager.setOnline(true);
  });
  await waitFor(() => {
    expect(send.mock.calls).toEqual([['u1', false]]);
  });
  await rerender({ focused: false });
  await rerender({ focused: true });
  expect(send).toHaveBeenCalledTimes(2);
});
