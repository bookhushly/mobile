import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { AppState } from 'react-native';

import { useDeskLive } from '@/features/receptionist/hooks/useDeskLive';
import { supabase } from '@/shared/supabase/client';

jest.mock('@/shared/supabase/client', () => ({
  supabase: {
    channel: jest.fn(),
    removeChannel: jest.fn(),
    getChannels: jest.fn(),
    realtime: { setAuth: jest.fn() },
  },
}));

type Binding = { type: string; filter: { event: string }; cb: () => void };
type FakeChannel = {
  topic: string;
  on: jest.Mock<FakeChannel, [string, { event: string }, () => void]>;
  subscribe: jest.Mock<FakeChannel, [((status: string) => void)?]>;
};

// A fake channel: records its bindings and lets the test send broadcasts and statuses.
function fakeChannel(topic = 'realtime:hotel:h1') {
  const bindings: Binding[] = [];
  let onStatus: ((status: string) => void) | undefined;
  const channel: FakeChannel = {
    topic,
    on: jest.fn((type: string, filter: { event: string }, cb: () => void) => {
      bindings.push({ type, filter, cb });
      return channel;
    }),
    subscribe: jest.fn((cb?: (status: string) => void) => {
      onStatus = cb;
      return channel;
    }),
  };
  return {
    channel,
    bindings,
    status: (s: string) => {
      onStatus?.(s);
    },
    changed: () => {
      for (const b of bindings) if (b.type === 'broadcast' && b.filter.event === 'changed') b.cb();
    },
  };
}

const OPTS = { cancelRefetch: false };
const flush = () =>
  act(async () => {
    for (let i = 0; i < 5; i += 1) await Promise.resolve();
  });

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  AppState.currentState = 'active';
});
afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
  AppState.currentState = 'active';
});

async function run(existing: FakeChannel[] = []) {
  const fake = fakeChannel();
  const order: string[] = [];
  const channel = jest.spyOn(supabase, 'channel').mockImplementation(() => {
    order.push('join');
    return fake.channel as never;
  });
  const removeChannel = jest.spyOn(supabase, 'removeChannel').mockImplementation(() => {
    order.push('remove');
    return Promise.resolve('ok');
  });
  jest.spyOn(supabase, 'getChannels').mockReturnValue(existing as never);
  const setAuth = jest.spyOn(supabase.realtime, 'setAuth').mockImplementation(() => {
    order.push('auth');
    return Promise.resolve();
  });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  const invalidate = jest.spyOn(qc, 'invalidateQueries').mockResolvedValue(undefined);
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  );
  const hook = await renderHook(
    () => {
      useDeskLive('h1');
    },
    { wrapper },
  );
  await flush();
  return {
    fake,
    order,
    channel,
    setAuth,
    invalidate,
    removeChannel,
    done: async () => {
      await hook.unmount();
      qc.clear();
    },
  };
}

it('joins the private hotel:<id> channel with the user’s token and refetches once joined', async () => {
  const { fake, order, channel, invalidate, done } = await run();
  expect(channel).toHaveBeenCalledWith('hotel:h1', { config: { private: true } });
  expect(order).toEqual(['auth', 'join']);
  expect(fake.bindings.map((b) => [b.type, b.filter])).toEqual([
    ['broadcast', { event: 'changed' }],
  ]);
  expect(invalidate).not.toHaveBeenCalled();
  await act(() => {
    fake.status('SUBSCRIBED');
  });
  expect(invalidate).toHaveBeenCalledTimes(1);
  // An in-flight refetch is kept, not cancelled and restarted.
  expect(invalidate).toHaveBeenCalledWith({ queryKey: ['desk', 'h1'] }, OPTS);
  await done();
});

it('removes a same-topic channel that is still leaving before joining (a quick remount)', async () => {
  const leaving = fakeChannel().channel;
  const other = fakeChannel('realtime:hotel:h2').channel;
  const { order, removeChannel, done } = await run([leaving, other]);
  expect(order).toEqual(['remove', 'auth', 'join']);
  expect(removeChannel).toHaveBeenCalledWith(leaving);
  expect(removeChannel).not.toHaveBeenCalledWith(other);
  await done();
});

it('a burst inside 5 s is at most two invalidations: leading and trailing', async () => {
  const { fake, invalidate, done } = await run();
  await act(() => {
    for (let i = 0; i < 10; i++) {
      fake.changed();
      jest.advanceTimersByTime(400);
    }
  });
  expect(invalidate).toHaveBeenCalledTimes(1);
  await act(() => {
    jest.advanceTimersByTime(10_000);
  });
  expect(invalidate).toHaveBeenCalledTimes(2);
  await done();
});

it('never invalidates while the app is in the background', async () => {
  const { fake, invalidate, done } = await run();
  AppState.currentState = 'background';
  await act(() => {
    fake.status('SUBSCRIBED');
    fake.changed();
    jest.advanceTimersByTime(6_000);
  });
  expect(invalidate).not.toHaveBeenCalled();
  await done();
});

it('ignores other statuses and removes the channel on unmount, cancelling a pending bump', async () => {
  const { fake, invalidate, removeChannel, done } = await run();
  await act(() => {
    fake.status('CHANNEL_ERROR');
    fake.status('TIMED_OUT');
    fake.status('CLOSED');
    fake.changed();
    fake.changed();
  });
  expect(invalidate).toHaveBeenCalledTimes(1);
  await done();
  expect(removeChannel).toHaveBeenCalledWith(fake.channel);
  await act(() => {
    jest.advanceTimersByTime(6_000);
  });
  expect(invalidate).toHaveBeenCalledTimes(1);
});

it('an unmount before the join finishes never joins', async () => {
  const fake = fakeChannel();
  const channel = jest.spyOn(supabase, 'channel').mockReturnValue(fake.channel as never);
  jest.spyOn(supabase, 'getChannels').mockReturnValue([]);
  let authed: () => void = () => undefined;
  jest.spyOn(supabase.realtime, 'setAuth').mockImplementation(
    () =>
      new Promise<void>((r) => {
        authed = r;
      }),
  );
  const qc = new QueryClient();
  const hook = await renderHook(
    () => {
      useDeskLive('h1');
    },
    {
      wrapper: ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={qc}>{children}</QueryClientProvider>
      ),
    },
  );
  await hook.unmount();
  authed();
  await flush();
  expect(channel).not.toHaveBeenCalled();
  qc.clear();
});
