import type { QueryClient } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';

import { setFollowing } from '@/features/customer/api/followApi';
import type { FollowDb } from '@/features/customer/api/followDb';
import { useFollow } from '@/features/customer/hooks/useFollow';
import { useSignInPrompt } from '@/features/customer/hooks/useSignInPrompt';
import { FOLLOW_FAILED } from '@/features/customer/ui/waitlistWords';
import { err, ok } from '@/shared/lib/result';
import { announce } from '@/shared/ui/announce';

import { makeQueryClient, USER, wrapper } from './customerTestUtils';

jest.mock('@/shared/api/instance', () => ({ api: {} }));
jest.mock('@/features/customer/api/followApi', () => ({ setFollowing: jest.fn() }));
const mockRead = jest.fn<
  ReturnType<FollowDb['isFollowing']>,
  Parameters<FollowDb['isFollowing']>
>();
jest.mock('@/features/customer/api/followDb', () => ({
  followDb: { isFollowing: (u: string, v: string) => mockRead(u, v) },
}));
jest.mock('@/shared/ui/announce', () => ({ announce: jest.fn() }));

const mockSet = jest.mocked(setFollowing);
const VENDOR = 'v1';

let qc: QueryClient;
beforeEach(() => {
  jest.clearAllMocks();
  qc = makeQueryClient();
  useSignInPrompt.setState({ reason: null, pendingSave: null });
  mockRead.mockResolvedValue(ok(false));
  mockSet.mockImplementation((_c, _v, following) => Promise.resolve(ok(following)));
});

const render = (userId = USER) =>
  renderHook(() => useFollow(userId, VENDOR, 'Eko Live'), { wrapper: wrapper(qc) });

it('signed out: no read, and a tap opens the sign-in sheet', async () => {
  const h = await render('');
  expect(h.result.current.following).toBe(false);
  expect(h.result.current.pending).toBe(false);
  await act(() => {
    h.result.current.toggle();
  });
  expect(useSignInPrompt.getState().reason).toBe('follow');
  expect(mockRead).not.toHaveBeenCalled();
  expect(mockSet).not.toHaveBeenCalled();
});

it('reads my row; off while reading', async () => {
  mockRead.mockResolvedValue(ok(true));
  const h = await render();
  await waitFor(() => {
    expect(h.result.current.following).toBe(true);
  });
  expect(h.result.current.pending).toBe(false);
  expect(mockRead).toHaveBeenCalledWith(USER, VENDOR);
});

it('a tap sends the opposite explicitly and takes the answer as the state', async () => {
  const h = await render();
  await waitFor(() => {
    expect(mockRead).toHaveBeenCalled();
  });
  await waitFor(() => {
    expect(h.result.current.pending).toBe(false);
  });
  await act(async () => {
    h.result.current.toggle();
    await Promise.resolve();
  });
  await waitFor(() => {
    expect(h.result.current.following).toBe(true);
  });
  expect(mockSet).toHaveBeenLastCalledWith({}, VENDOR, true);
  expect(announce).toHaveBeenCalledWith('Following Eko Live');
  await act(async () => {
    h.result.current.toggle();
    await Promise.resolve();
  });
  await waitFor(() => {
    expect(h.result.current.following).toBe(false);
  });
  expect(mockSet).toHaveBeenLastCalledWith({}, VENDOR, false);
});

it('the server answer wins over what was asked', async () => {
  mockSet.mockResolvedValue(ok(false));
  const h = await render();
  await waitFor(() => {
    expect(h.result.current.pending).toBe(false);
  });
  await act(async () => {
    h.result.current.toggle();
    await Promise.resolve();
  });
  await waitFor(() => {
    expect(mockSet).toHaveBeenCalled();
  });
  expect(h.result.current.following).toBe(false);
});

it('a failure: neutral line, state unchanged', async () => {
  mockRead.mockResolvedValue(ok(true));
  mockSet.mockResolvedValue(err({ kind: 'unavailable', status: 500, code: 'follow_failed' }));
  const h = await render();
  await waitFor(() => {
    expect(h.result.current.following).toBe(true);
  });
  await act(async () => {
    h.result.current.toggle();
    await Promise.resolve();
  });
  await waitFor(() => {
    expect(h.result.current.note).toBe(FOLLOW_FAILED);
  });
  expect(h.result.current.following).toBe(true);
  expect(h.result.current.pending).toBe(false);
});

it('401: the sign-in sheet', async () => {
  mockSet.mockResolvedValue(err({ kind: 'auth' }));
  const h = await render();
  await waitFor(() => {
    expect(h.result.current.pending).toBe(false);
  });
  await act(async () => {
    h.result.current.toggle();
    await Promise.resolve();
  });
  await waitFor(() => {
    expect(useSignInPrompt.getState().reason).toBe('follow');
  });
  expect(h.result.current.note).toBeNull();
});

it('a failed read shows Follow and stays tappable', async () => {
  mockRead.mockResolvedValue(err({ kind: 'network' }));
  const h = await render();
  await waitFor(() => {
    expect(h.result.current.pending).toBe(false);
  });
  expect(h.result.current.following).toBe(false);
});
