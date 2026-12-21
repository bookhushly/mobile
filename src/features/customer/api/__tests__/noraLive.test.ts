import { subscribeNora, type NoraLiveHandlers } from '@/features/customer/api/noraLive';

type Listener = {
  filter: { event: string; table: string; filter: string };
  cb: (p: unknown) => void;
};

const mockLog: string[] = [];
const mockState: {
  channels: { topic: string }[];
  listeners: Listener[];
  onSubscribe: ((s: string) => void) | null;
} = { channels: [], listeners: [], onSubscribe: null };

jest.mock('@/shared/supabase/client', () => {
  const channel = (topic: string) => {
    mockLog.push(`channel ${topic}`);
    const ch = {
      topic: `realtime:${topic}`,
      on: (_type: string, filter: Listener['filter'], cb: Listener['cb']) => {
        mockState.listeners.push({ filter, cb });
        return ch;
      },
      subscribe: (cb: (s: string) => void) => {
        mockLog.push('subscribe');
        mockState.onSubscribe = cb;
        return ch;
      },
    };
    mockState.channels.push(ch);
    return ch;
  };
  return {
    supabase: {
      getChannels: () => mockState.channels,
      removeChannel: (c: { topic: string }) => {
        mockLog.push(`remove ${c.topic}`);
        mockState.channels = mockState.channels.filter((x) => x !== c);
        return Promise.resolve('ok');
      },
      realtime: {
        setAuth: () => {
          mockLog.push('setAuth');
          return Promise.resolve();
        },
      },
      channel,
    },
  };
});

const C1 = '7d0f0c4e-1b2a-4c3d-8e9f-0a1b2c3d4e5f';
const flush = async () => {
  for (let i = 0; i < 5; i++) await Promise.resolve();
};

function handlers() {
  return {
    onMessage: jest.fn<undefined, Parameters<NoraLiveHandlers['onMessage']>>(),
    onStatus: jest.fn<undefined, Parameters<NoraLiveHandlers['onStatus']>>(),
    onConnected: jest.fn<undefined, Parameters<NoraLiveHandlers['onConnected']>>(),
  };
}

beforeEach(() => {
  mockLog.length = 0;
  mockState.channels = [];
  mockState.listeners = [];
  mockState.onSubscribe = null;
});

it('sets the user token, then joins one channel filtered to the conversation', async () => {
  const h = handlers();
  subscribeNora(C1, h);
  await flush();
  expect(mockLog).toEqual(['setAuth', `channel nora:${C1}`, 'subscribe']);
  expect(mockState.listeners.map((l) => l.filter)).toEqual([
    {
      event: 'INSERT',
      schema: 'public',
      table: 'support_messages',
      filter: `conversation_id=eq.${C1}`,
    },
    { event: 'UPDATE', schema: 'public', table: 'support_conversations', filter: `id=eq.${C1}` },
  ]);
  mockState.onSubscribe?.('SUBSCRIBED');
  expect(h.onConnected).toHaveBeenLastCalledWith(true);
  mockState.onSubscribe?.('CHANNEL_ERROR');
  expect(h.onConnected).toHaveBeenLastCalledWith(false);
});

it('passes on assistant and agent rows and statuses; ignores user rows and junk', async () => {
  const h = handlers();
  subscribeNora(C1, h);
  await flush();
  const [insert, update] = mockState.listeners;
  const row = (role: string) => ({
    new: { id: `m-${role}`, role, content: 'x', created_at: '2026-12-21T10:00:00Z' },
  });
  insert?.cb(row('user'));
  insert?.cb(row('agent'));
  insert?.cb(row('assistant'));
  insert?.cb({ new: { id: 1 } });
  expect(h.onMessage.mock.calls.map((c) => c[0].role)).toEqual(['agent', 'assistant']);
  update?.cb({ new: { id: C1, status: 'active_human' } });
  update?.cb({ new: { status: 'nonsense' } });
  expect(h.onStatus.mock.calls).toEqual([['active_human']]);
});

it('passes on the agent’s first name when the update carries it', async () => {
  const h = handlers();
  subscribeNora(C1, h);
  await flush();
  const update = mockState.listeners[1];
  update?.cb({ new: { id: C1, status: 'active_human', assigned_name: 'Ada' } });
  update?.cb({ new: { id: C1, status: 'resolved', assigned_name: null } });
  expect(h.onStatus.mock.calls).toEqual([
    ['active_human', 'Ada'],
    ['resolved', null],
  ]);
});

it('unsubscribing removes the channel', async () => {
  const stop = subscribeNora(C1, handlers());
  await flush();
  stop();
  expect(mockLog[mockLog.length - 1]).toBe(`remove realtime:nora:${C1}`);
});

it('unsubscribing before the join finishes never joins', async () => {
  const stop = subscribeNora(C1, handlers());
  stop();
  await flush();
  expect(mockLog).toEqual(['setAuth']);
  expect(mockState.channels).toHaveLength(0);
});

it('a status after unsubscribing is ignored', async () => {
  const h = handlers();
  const stop = subscribeNora(C1, h);
  await flush();
  stop();
  mockState.onSubscribe?.('CLOSED');
  expect(h.onConnected).not.toHaveBeenCalled();
});

it('a same-topic channel still leaving is removed first', async () => {
  mockState.channels.push({ topic: `realtime:nora:${C1}` });
  subscribeNora(C1, handlers());
  await flush();
  expect(mockLog.slice(0, 3)).toEqual([
    `remove realtime:nora:${C1}`,
    'setAuth',
    `channel nora:${C1}`,
  ]);
});

it('never subscribes with an id that is not a UUID', async () => {
  subscribeNora('x,eq.1', handlers());
  await flush();
  expect(mockLog).toEqual([]);
});
