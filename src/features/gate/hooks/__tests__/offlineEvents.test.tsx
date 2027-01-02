import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { useScannableEvents } from '@/features/gate/hooks/useScannableEvents';
import { RESEND_MS, useSendWaiting } from '@/features/gate/hooks/useSendWaiting';
import { sendWaiting } from '@/features/gate/offline/sendWaiting';

const mockAssignments = jest.fn();
jest.mock('@/shared/supabase/scannerDb', () => ({
  scannerDb: {
    assignments: (...a: unknown[]): unknown => mockAssignments(...a),
    vendorLinks: () => Promise.resolve({ data: [], error: null }),
  },
}));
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
  expect(result.current.unreachable).toBe(true);
  client.clear();
});

describe('a load that fails or never answers', () => {
  const open = (retry = false) => {
    const client = new QueryClient({ defaultOptions: { queries: { retry } } });
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    return renderHook(() => useScannableEvents('u1'), { wrapper });
  };
  afterEach(() => {
    jest.useRealTimers();
  });

  it('a venue connection that passes nothing gives up, and the saved lists may show', async () => {
    jest.useFakeTimers();
    mockAssignments.mockReturnValue(new Promise(() => undefined));
    const { result } = await open();
    expect(result.current.unreachable).toBe(false);
    await act(() => jest.advanceTimersByTimeAsync(10_100));
    expect(result.current.unreachable).toBe(true);
    // Trying again keeps the saved lists up while it waits.
    await act(() => {
      void result.current.refresh();
    });
    expect(result.current.unreachable).toBe(true);
  });

  it('a refusal is an answer: nothing stands in for it', async () => {
    mockAssignments.mockResolvedValue({
      data: null,
      error: { code: '42501', status: 403 },
    });
    const { result } = await open();
    await waitFor(() => {
      expect(result.current.state.status).toBe('error');
    });
    expect(result.current.unreachable).toBe(false);
  });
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
    expect(send.mock.calls.map((c) => c.slice(0, 2))).toEqual([['u1', false]]);
  });
  await rerender({ focused: false });
  await rerender({ focused: true });
  expect(send).toHaveBeenCalledTimes(2);
});

it('keeps trying while the list stays open, and stops for good once it is left', async () => {
  jest.useFakeTimers();
  const { unmount } = await renderHook(() => {
    useSendWaiting('u1', true);
  });
  await act(() => jest.advanceTimersByTimeAsync(RESEND_MS));
  expect(send).toHaveBeenCalledTimes(2);
  const live = send.mock.calls[0]?.[2];
  expect(live?.()).toBe(true);
  await unmount();
  expect(live?.()).toBe(false);
  await jest.advanceTimersByTimeAsync(RESEND_MS * 2);
  expect(send).toHaveBeenCalledTimes(2);
  jest.useRealTimers();
});
