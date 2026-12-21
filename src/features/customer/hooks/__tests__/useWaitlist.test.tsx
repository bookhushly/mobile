import type { QueryClient } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';

import { fetchWaitlist, joinWaitlist, leaveWaitlist } from '@/features/customer/api/waitlistApi';
import { useSignInPrompt } from '@/features/customer/hooks/useSignInPrompt';
import { useWaitlist } from '@/features/customer/hooks/useWaitlist';
import {
  EVENT_GONE,
  JOIN_FAILED,
  JOIN_REFUSED,
  LEAVE_FAILED,
  LEAVE_REFUSED,
  LEFT_WAITLIST,
  ON_WAITLIST,
} from '@/features/customer/ui/waitlistWords';
import type { ApiError } from '@/shared/lib/errors';
import { err, ok } from '@/shared/lib/result';
import { announce } from '@/shared/ui/announce';

import { makeQueryClient, USER, wrapper } from './customerTestUtils';

jest.mock('@/shared/api/instance', () => ({ api: {} }));
jest.mock('@/features/customer/api/waitlistApi', () => ({
  fetchWaitlist: jest.fn(),
  joinWaitlist: jest.fn(),
  leaveWaitlist: jest.fn(),
}));
const mockCue = jest.fn<undefined, [string]>();
jest.mock('@/shared/platform/haptics', () => ({
  successHaptic: () => {
    mockCue('success');
  },
}));
jest.mock('@/shared/ui/announce', () => ({ announce: jest.fn() }));

const mockFetch = jest.mocked(fetchWaitlist);
const mockJoin = jest.mocked(joinWaitlist);
const mockLeave = jest.mocked(leaveWaitlist);
const EVENT = 'e1';

let qc: QueryClient;
let ticketsBack: jest.Mock<Promise<boolean>, []>;
beforeEach(() => {
  jest.clearAllMocks();
  qc = makeQueryClient();
  ticketsBack = jest.fn(() => Promise.resolve(true));
  useSignInPrompt.setState({ reason: null, pendingSave: null });
  mockFetch.mockResolvedValue(ok(false));
  mockJoin.mockResolvedValue(ok(true));
  mockLeave.mockResolvedValue(ok(true));
});

const render = (userId = USER) =>
  renderHook(() => useWaitlist(userId, EVENT, ticketsBack), { wrapper: wrapper(qc) });

it('signed out: never reads, and Join opens the sign-in sheet', async () => {
  const h = await render('');
  expect(h.result.current.onList).toBe(false);
  await act(() => {
    h.result.current.join();
  });
  expect(useSignInPrompt.getState().reason).toBe('waitlist');
  expect(mockFetch).not.toHaveBeenCalled();
  expect(mockJoin).not.toHaveBeenCalled();
});

it('on the list only when GET says so', async () => {
  mockFetch.mockResolvedValue(ok(true));
  const h = await render();
  await waitFor(() => {
    expect(h.result.current.onList).toBe(true);
  });
});

it('a failed GET shows Join, never Leave', async () => {
  mockFetch.mockResolvedValue(err({ kind: 'network' }));
  const h = await render();
  await waitFor(() => {
    expect(mockFetch).toHaveBeenCalled();
  });
  expect(h.result.current.onList).toBe(false);
});

it('join: on the list, haptic and announced', async () => {
  const h = await render();
  await act(async () => {
    h.result.current.join();
    await Promise.resolve();
  });
  await waitFor(() => {
    expect(h.result.current.onList).toBe(true);
  });
  expect(mockJoin).toHaveBeenCalledTimes(1);
  expect(mockCue).toHaveBeenCalledWith('success');
  expect(announce).toHaveBeenCalledWith(ON_WAITLIST);
  expect(h.result.current.note).toBeNull();
});

it('a double tap sends one join', async () => {
  let resolve: (v: Awaited<ReturnType<typeof joinWaitlist>>) => void = () => undefined;
  mockJoin.mockReturnValue(
    new Promise((r) => {
      resolve = r;
    }),
  );
  const h = await render();
  await act(() => {
    h.result.current.join();
    h.result.current.join();
  });
  expect(h.result.current.pending).toBe(true);
  await act(async () => {
    resolve(ok(true));
    await Promise.resolve();
  });
  expect(mockJoin).toHaveBeenCalledTimes(1);
  await waitFor(() => {
    expect(h.result.current.pending).toBe(false);
  });
});

it('leave: off the list and announced', async () => {
  mockFetch.mockResolvedValue(ok(true));
  const h = await render();
  await waitFor(() => {
    expect(h.result.current.onList).toBe(true);
  });
  await act(async () => {
    h.result.current.leave();
    await Promise.resolve();
  });
  await waitFor(() => {
    expect(h.result.current.onList).toBe(false);
  });
  expect(announce).toHaveBeenCalledWith(LEFT_WAITLIST);
});

it('409 but the re-read still says sold out (or failed): the neutral try again', async () => {
  ticketsBack.mockResolvedValue(false);
  mockJoin.mockResolvedValue(err({ kind: 'conflict', code: 'tickets_available' }));
  const h = await render();
  await act(async () => {
    h.result.current.join();
    await Promise.resolve();
  });
  await waitFor(() => {
    expect(h.result.current.note).toBe(JOIN_FAILED);
  });
  expect(ticketsBack).toHaveBeenCalledTimes(1);
});

it('401 on Leave opens the sign-in sheet', async () => {
  mockFetch.mockResolvedValue(ok(true));
  mockLeave.mockResolvedValue(err({ kind: 'auth' }));
  const h = await render();
  await waitFor(() => {
    expect(h.result.current.onList).toBe(true);
  });
  await act(async () => {
    h.result.current.leave();
    await Promise.resolve();
  });
  await waitFor(() => {
    expect(useSignInPrompt.getState().reason).toBe('waitlist');
  });
  expect(h.result.current.onList).toBe(true);
  expect(h.result.current.note).toBeNull();
});

it('a slow GET started before the join can’t flip the state back', async () => {
  let resolveGet: (v: Awaited<ReturnType<typeof fetchWaitlist>>) => void = () => undefined;
  mockFetch.mockReturnValue(
    new Promise((r) => {
      resolveGet = r;
    }),
  );
  const h = await render();
  await waitFor(() => {
    expect(mockFetch).toHaveBeenCalled();
  });
  await act(async () => {
    h.result.current.join();
    await Promise.resolve();
  });
  await waitFor(() => {
    expect(h.result.current.onList).toBe(true);
  });
  await act(async () => {
    resolveGet(ok(false));
    // Past TanStack's batched (0 ms timer) notifications, so a late result would have landed.
    await new Promise((r) => setTimeout(r, 20));
  });
  expect(qc.isFetching()).toBe(0);
  expect(h.result.current.onList).toBe(true);
});

it('409 tickets_available: tells the screen, no error line', async () => {
  mockJoin.mockResolvedValue(err({ kind: 'conflict', code: 'tickets_available' }));
  const h = await render();
  await act(async () => {
    h.result.current.join();
    await Promise.resolve();
  });
  await waitFor(() => {
    expect(ticketsBack).toHaveBeenCalledTimes(1);
  });
  expect(h.result.current.note).toBeNull();
  expect(h.result.current.onList).toBe(false);
});

it.each<[ApiError, 'join' | 'leave', string]>([
  [{ kind: 'network' }, 'join', JOIN_FAILED],
  [{ kind: 'rateLimited' }, 'join', JOIN_FAILED],
  [{ kind: 'unavailable', status: 500, code: 'join_failed' }, 'join', JOIN_FAILED],
  [{ kind: 'timeout' }, 'leave', LEAVE_FAILED],
  [{ kind: 'unavailable', status: 500, code: 'leave_failed' }, 'leave', LEAVE_FAILED],
  [{ kind: 'notFound', code: 'not_found' }, 'join', EVENT_GONE],
  [{ kind: 'unknown', status: 400, code: 'bad_request' }, 'join', JOIN_REFUSED],
  [{ kind: 'forbidden' }, 'join', JOIN_REFUSED],
  [{ kind: 'forbidden' }, 'leave', LEAVE_REFUSED],
])('%p on %s → a neutral line, the state unchanged', async (e, action, line) => {
  mockFetch.mockResolvedValue(ok(action === 'leave'));
  (action === 'join' ? mockJoin : mockLeave).mockResolvedValue(err(e));
  const h = await render();
  await waitFor(() => {
    expect(mockFetch).toHaveBeenCalled();
  });
  await waitFor(() => {
    expect(h.result.current.onList).toBe(action === 'leave');
  });
  await act(async () => {
    h.result.current[action]();
    await Promise.resolve();
  });
  await waitFor(() => {
    expect(h.result.current.note).toBe(line);
  });
  expect(h.result.current.onList).toBe(action === 'leave');
  expect(mockCue).not.toHaveBeenCalled();
});

it('401: the sign-in sheet, no error line', async () => {
  mockJoin.mockResolvedValue(err({ kind: 'auth' }));
  const h = await render();
  await act(async () => {
    h.result.current.join();
    await Promise.resolve();
  });
  await waitFor(() => {
    expect(useSignInPrompt.getState().reason).toBe('waitlist');
  });
  expect(h.result.current.note).toBeNull();
});
