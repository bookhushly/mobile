import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, renderHook, waitFor } from '@testing-library/react-native';
import { useEffect, type ReactNode } from 'react';

import type { ModeInputs } from '@/features/mode/domain/resolveMode';
import { resolveRoute } from '@/features/mode/domain/route';
import { MODE_LOOKUP_TIMEOUT_MS, useModeState } from '@/features/mode/hooks/useModeState';
import type { ApiError } from '@/shared/lib/errors';
import type { memoryKv } from '@/shared/lib/kv';
import { err, ok, type Result } from '@/shared/lib/result';
import { runAlwaysWipes } from '@/shared/lib/signOutGuard';

jest.mock('@/shared/platform/storage', () => {
  const { memoryKv: make } =
    jest.requireActual<typeof import('@/shared/lib/kv')>('@/shared/lib/kv');
  return { plainKv: make() };
});
const mockKv = jest.requireMock<{ plainKv: ReturnType<typeof memoryKv> }>(
  '@/shared/platform/storage',
).plainKv;
jest.mock('@/shared/supabase/client', () => ({ supabase: {} }));
jest.mock('@/shared/supabase/scannerDb', () => ({ scannerDb: {} }));
const mockLoad = jest.fn<Promise<Result<ModeInputs, ApiError>>, []>();
jest.mock('@/features/mode/api/loadModeInputs', () => ({
  loadModeInputs: () => mockLoad(),
}));

const customer: ModeInputs = { role: 'customer', hotelStaff: null, activeScannerCount: 0 };
const staffCustomer: ModeInputs = { role: 'customer', hotelStaff: null, activeScannerCount: 2 };

let client: QueryClient;
function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

function routeOf(r: { current: Pick<ReturnType<typeof useModeState>, 'state' | 'chosen'> }) {
  return resolveRoute({
    versionOk: true,
    auth: 'signedIn',
    mode: r.current.state,
    chosenMode: r.current.chosen,
    recovery: false,
    browsing: false,
  });
}

beforeEach(async () => {
  // Fake timers: TanStack's batched notify timer only runs inside waitFor()/act(), never between
  // a test's last assertion and its teardown.
  jest.useFakeTimers();
  await runAlwaysWipes();
  for (const k of Object.keys(mockKv.dump())) await mockKv.delete(k);
  mockLoad.mockReset();
  onlineManager.setOnline(true);
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
});

// Unmount first, then clear the client and flush pending timers inside act(): nothing may
// update a hook after its test has ended.
afterEach(async () => {
  await cleanup();
  client.clear();
  onlineManager.setOnline(true);
  await act(async () => {
    await jest.runOnlyPendingTimersAsync();
  });
  jest.useRealTimers();
});

async function seedCache(userId: string, inputs: ModeInputs) {
  mockLoad.mockResolvedValueOnce(ok(inputs));
  const first = await renderHook(() => useModeState(userId), { wrapper });
  await waitFor(() => {
    expect(first.result.current.state.status).toBe('ready');
  });
  await waitFor(() => {
    expect(mockKv.dump()[`bh.mode.last.${userId}`]).toBeDefined();
  });
  await first.unmount();
  client.clear();
}

it('saves the resolution on success (modes and default only)', async () => {
  await seedCache('u-save', staffCustomer);
  expect(JSON.parse(mockKv.dump()['bh.mode.last.u-save'] ?? '')).toEqual({
    modes: ['gate', 'customer'],
    defaultMode: 'gate',
  });
});

it('offline cold start with a cached resolution -> the customer route', async () => {
  await seedCache('u1', customer);
  onlineManager.setOnline(false);
  const { result } = await renderHook(() => useModeState('u1'), { wrapper });
  await waitFor(() => {
    expect(routeOf(result)).toBe('customer');
  });
  expect(mockLoad).toHaveBeenCalledTimes(1); // only the seeding run: the live lookup is paused
});

it('offline cold start with a cached gate resolution -> the gate route', async () => {
  await seedCache('u-gate', staffCustomer);
  onlineManager.setOnline(false);
  const { result } = await renderHook(() => useModeState('u-gate'), { wrapper });
  await waitFor(() => {
    expect(routeOf(result)).toBe('gate');
  });
});

// A stored session with nothing to fall back on must never pin the loading screen (owner's
// report, 2026-12-23): offline it ends on the "couldn't load your account" screen (retry, sign
// out), and coming back online resumes the paused lookup on its own.
it('offline cold start without a cache -> mode error, then the mode once back online', async () => {
  onlineManager.setOnline(false);
  const { result } = await renderHook(() => useModeState('u2'), { wrapper });
  await waitFor(() => {
    expect(routeOf(result)).toBe('modeError');
  });
  expect(mockLoad).not.toHaveBeenCalled();
  mockLoad.mockResolvedValueOnce(ok(customer));
  await act(() => {
    onlineManager.setOnline(true);
  });
  await waitFor(() => {
    expect(routeOf(result)).toBe('customer');
  });
});

it('a lookup that never answers ends on mode error, not an endless loading screen', async () => {
  mockLoad.mockReturnValue(new Promise(() => undefined));
  const { result } = await renderHook(() => useModeState('u-hang'), { wrapper });
  expect(routeOf(result)).toBe('loading');
  await act(async () => {
    await jest.advanceTimersByTimeAsync(MODE_LOOKUP_TIMEOUT_MS);
  });
  await waitFor(() => {
    expect(routeOf(result)).toBe('modeError');
  });
});

it('a lookup that never answers falls back to the cached mode (a timeout is transient)', async () => {
  await seedCache('u-hang2', customer);
  mockLoad.mockReturnValue(new Promise(() => undefined));
  const { result } = await renderHook(() => useModeState('u-hang2'), { wrapper });
  await act(async () => {
    await jest.advanceTimersByTimeAsync(MODE_LOOKUP_TIMEOUT_MS);
  });
  await waitFor(() => {
    expect(routeOf(result)).toBe('customer');
  });
});

it('an account whose profile is gone ends on mode error (retry and sign out)', async () => {
  mockLoad.mockResolvedValueOnce(err({ kind: 'notFound' }));
  const { result } = await renderHook(() => useModeState('u-gone'), { wrapper });
  await waitFor(() => {
    expect(routeOf(result)).toBe('modeError');
  });
});

it('a transient failure with a cache -> the cached mode', async () => {
  await seedCache('u3', customer);
  mockLoad.mockResolvedValueOnce(err({ kind: 'network' }));
  const { result } = await renderHook(() => useModeState('u3'), { wrapper });
  await waitFor(() => {
    expect(routeOf(result)).toBe('customer');
  });
});

it('a transient failure without a cache -> mode error', async () => {
  mockLoad.mockResolvedValueOnce(err({ kind: 'unavailable', status: 503 }));
  const { result } = await renderHook(() => useModeState('u4'), { wrapper });
  await waitFor(() => {
    expect(routeOf(result)).toBe('modeError');
  });
});

it('a non-transient failure shows the error even with a cache', async () => {
  await seedCache('u5', customer);
  mockLoad.mockResolvedValueOnce(err({ kind: 'forbidden' }));
  const { result } = await renderHook(() => useModeState('u5'), { wrapper });
  await waitFor(() => {
    expect(routeOf(result)).toBe('modeError');
  });
});

it('sign-out (the always-wipes) deletes the cached resolution', async () => {
  await seedCache('u6', customer);
  await runAlwaysWipes();
  expect(mockKv.dump()['bh.mode.last.u6']).toBeUndefined();
});

// The mode-error route calls this hook too (for retry). Mounting it must not look the account up
// again: that put the root back on loading, which closed the screen, and it reopened on the next
// failure, about once a second, too fast to tap Sign out (2026-12-24).
describe('with the mode error screen mounted', () => {
  let shown: ReturnType<typeof resolveRoute>[] = [];
  let retry: () => void = () => undefined;
  function ErrorRoute() {
    const mode = useModeState('u-loop');
    useEffect(() => {
      retry = mode.retry;
    });
    return null;
  }
  function Root() {
    const { state, chosen } = useModeState('u-loop');
    const route = routeOf({ current: { state, chosen } });
    useEffect(() => {
      shown.push(route);
    }, [route]);
    return route === 'modeError' ? <ErrorRoute /> : null;
  }
  const settle = () =>
    act(async () => {
      await jest.advanceTimersByTimeAsync(5_000);
    });

  beforeEach(() => {
    shown = [];
  });

  it('stays on the error, and looks the account up only when asked to retry', async () => {
    mockLoad.mockResolvedValue(err({ kind: 'notFound' }));
    await render(<Root />, { wrapper });
    await settle();
    expect(shown).toEqual(['loading', 'modeError']);
    expect(mockLoad).toHaveBeenCalledTimes(1);

    await act(() => {
      retry();
    });
    await settle();
    expect(mockLoad).toHaveBeenCalledTimes(2);
    expect(shown.at(-1)).toBe('modeError');

    mockLoad.mockResolvedValue(ok(customer));
    await act(() => {
      retry();
    });
    await settle();
    expect(shown.at(-1)).toBe('customer');
  });
});

it('signing out and back in looks the account up again after an error', async () => {
  mockLoad.mockResolvedValueOnce(err({ kind: 'notFound' }));
  const { result, rerender } = await renderHook(
    ({ id }: { id: string | null }) => useModeState(id),
    { wrapper, initialProps: { id: 'u-back' } },
  );
  await waitFor(() => {
    expect(routeOf(result)).toBe('modeError');
  });
  await rerender({ id: null });
  mockLoad.mockResolvedValueOnce(ok(customer));
  await rerender({ id: 'u-back' });
  await waitFor(() => {
    expect(routeOf(result)).toBe('customer');
  });
});
