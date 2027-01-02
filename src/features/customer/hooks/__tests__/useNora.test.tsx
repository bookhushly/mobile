import { onlineManager } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import { AppState, type AppStateStatus } from 'react-native';

import type { NoraSend } from '@/features/customer/api/noraApi';
import type { NoraDb, Thread } from '@/features/customer/api/noraDb';
import type { NoraLiveHandlers } from '@/features/customer/api/noraLive';
import type { ChatReply } from '@/features/customer/domain/nora';
import { makeQueryClient, wrapper } from '@/features/customer/hooks/__tests__/customerTestUtils';
import { useNora, type NoraDeps } from '@/features/customer/hooks/useNora';
import {
  HANDOFF_MESSAGE,
  NORA_UNREACHABLE,
  SUPPORT_UNREACHABLE,
} from '@/features/customer/ui/noraWords';
import type { ApiError } from '@/shared/lib/errors';
import { err, ok, type Result } from '@/shared/lib/result';

jest.mock('@/shared/api/instance', () => ({ api: {} }));
jest.mock('@/shared/supabase/client', () => ({ supabase: {} }));
jest.mock('@/features/customer/hooks/noraSession', () => ({
  noraSessionId: () => Promise.resolve('s1'),
}));

const EMPTY: Thread = { conversationId: null, status: null, rows: [] };

async function setup(
  opts: {
    thread?: Result<Thread, ApiError>;
    replies?: Result<ChatReply, ApiError>[];
    /** The route answers only when `release` is called. */
    hold?: boolean;
    /** Answers to the first reads, in order; then `thread`. */
    threads?: Result<Thread, ApiError>[];
    /** A conversation to open (a notification tap). */
    open?: string | null;
  } = {},
) {
  const held: ((r: Result<ChatReply, ApiError>) => void)[] = [];
  const stopped: string[] = [];
  const sent: NoraSend[] = [];
  const replies = [...(opts.replies ?? [])];
  const firstReads = [...(opts.threads ?? [])];
  let live: NoraLiveHandlers | null = null;
  const subscribed: string[] = [];
  const thread = jest.fn<ReturnType<NoraDb['thread']>, Parameters<NoraDb['thread']>>(() =>
    Promise.resolve(firstReads.shift() ?? opts.thread ?? ok(EMPTY)),
  );
  const db: NoraDb = { thread };
  // The support routes (web PR 287): handed off, and stored, unless a test answers otherwise.
  const handOff = jest.fn<ReturnType<NoraDeps['handOff']>, Parameters<NoraDeps['handOff']>>(() =>
    Promise.resolve(ok({ status: 'pending_human' })),
  );
  const toPerson = jest.fn<ReturnType<NoraDeps['toPerson']>, Parameters<NoraDeps['toPerson']>>(() =>
    Promise.resolve(ok({ id: 'm-route' })),
  );
  let n = 0;
  let cid = 0;
  const deps: NoraDeps = {
    db,
    send: (_c, body) => {
      sent.push(body);
      if (opts.hold === true) {
        return new Promise((resolve) => {
          held.push(resolve);
        });
      }
      return Promise.resolve(replies.shift() ?? ok({ reply: 'Hello', conversationId: 'c1' }));
    },
    subscribe: (id, h) => {
      subscribed.push(id);
      live = h;
      return () => {
        stopped.push(id);
        live = null;
      };
    },
    sessionId: () => Promise.resolve('s1'),
    newKey: () => `k${String(++n)}`,
    newClientId: () => `cid${String(++cid)}`,
    handOff,
    toPerson,
  };
  const qc = makeQueryClient();
  const view = await renderHook((p: { open: string | null }) => useNora('u1', deps, p.open), {
    wrapper: wrapper(qc),
    initialProps: { open: opts.open ?? null },
  });
  return {
    ...view,
    thread,
    handOff,
    toPerson,
    sent,
    subscribed,
    stopped,
    live: () => live,
    release: (r: Result<ChatReply, ApiError>) => {
      held.shift()?.(r);
    },
  };
}

const messages = (r: { current: ReturnType<typeof useNora> }) =>
  r.current.thread.items.map((it) =>
    it.kind === 'message' ? [it.role, it.content, it.delivery] : ['notice', it.text],
  );

it('starts empty when there is no open conversation', async () => {
  const { result, thread } = await setup();
  await waitFor(() => {
    expect(result.current.loading).toBe(false);
  });
  expect(thread).toHaveBeenCalledWith('u1', null);
  expect(result.current.thread.items).toEqual([]);
  expect(result.current.phase).toBe('bot');
});

it('resumes an open conversation with its messages', async () => {
  const { result, subscribed } = await setup({
    thread: ok({
      conversationId: 'c9',
      status: 'active_human',
      rows: [{ id: 'm1', role: 'agent', content: 'Hi there', createdAt: '2026-12-21T10:00:00Z' }],
    }),
  });
  await waitFor(() => {
    expect(result.current.phase).toBe('human');
  });
  expect(messages(result)).toEqual([['agent', 'Hi there', 'sent']]);
  expect(subscribed).toEqual(['c9']);
});

it('sends to Nora, shows the reply and keeps the conversation', async () => {
  const { result, sent, subscribed } = await setup();
  await waitFor(() => {
    expect(result.current.loading).toBe(false);
  });
  await act(() => {
    result.current.send('  How do I pay?  ');
  });
  await waitFor(() => {
    expect(result.current.busy).toBe(false);
  });
  expect(sent).toEqual([
    {
      messages: [{ role: 'user', content: 'How do I pay?' }],
      conversationId: null,
      sessionId: 's1',
    },
  ]);
  expect(messages(result)).toEqual([
    ['user', 'How do I pay?', 'sent'],
    ['assistant', 'Hello', 'sent'],
  ]);
  expect(result.current.thread.conversationId).toBe('c1');
  expect(subscribed).toEqual(['c1']);
});

it('a transport failure is "couldn’t reach", never retried on its own; Try again resends once', async () => {
  const { result, sent } = await setup({ replies: [err({ kind: 'rateLimited' })] });
  await waitFor(() => {
    expect(result.current.loading).toBe(false);
  });
  await act(() => {
    result.current.send('Hi');
  });
  await waitFor(() => {
    expect(result.current.busy).toBe(false);
  });
  expect(sent).toHaveLength(1);
  expect(result.current.thread.items[0]).toMatchObject({
    delivery: 'failed',
    failNote: NORA_UNREACHABLE,
  });
  await act(() => {
    result.current.retry('k1');
  });
  await waitFor(() => {
    expect(result.current.busy).toBe(false);
  });
  expect(sent).toHaveLength(2);
  expect(sent[1]?.messages).toEqual([{ role: 'user', content: 'Hi' }]);
  expect(messages(result)).toEqual([
    ['user', 'Hi', 'sent'],
    ['assistant', 'Hello', 'sent'],
  ]);
});

it('the hourly limit stops sending to Nora', async () => {
  const { result } = await setup({
    replies: [ok({ reply: 'You have reached the limit.', limitReached: true })],
  });
  await waitFor(() => {
    expect(result.current.loading).toBe(false);
  });
  await act(() => {
    result.current.send('Hi');
  });
  await waitFor(() => {
    expect(result.current.limited).toBe(true);
  });
  expect(result.current.canSend).toBe(false);
  expect(messages(result)).toEqual([
    ['user', 'Hi', 'failed'],
    ['notice', 'You have reached the limit.'],
  ]);
  expect(result.current.send('Again')).toBe(false);
});

it('talk to a person with no conversation: creates one through Nora, then hands off', async () => {
  const { result, sent, handOff } = await setup();
  await waitFor(() => {
    expect(result.current.loading).toBe(false);
  });
  await act(() => {
    result.current.handOff();
  });
  await waitFor(() => {
    expect(result.current.phase).toBe('waiting');
  });
  expect(sent[0]?.messages).toEqual([{ role: 'user', content: HANDOFF_MESSAGE }]);
  expect(handOff).toHaveBeenCalledWith(expect.anything(), 'c1');
});

it('a 404 without the route’s code is a failed handoff, never a direct write', async () => {
  const { result, handOff } = await setup({
    thread: ok({ conversationId: 'c1', status: 'bot', rows: [] }),
  });
  handOff.mockResolvedValueOnce(err({ kind: 'notFound' }));
  await waitFor(() => {
    expect(result.current.thread.conversationId).toBe('c1');
  });
  await act(() => {
    result.current.handOff();
  });
  await waitFor(() => {
    expect(result.current.handoffFailed).toBe(true);
  });
  expect(result.current.phase).toBe('bot');
});

it('with a person, messages go straight into the conversation, never to Nora', async () => {
  const { result, sent, toPerson } = await setup({
    thread: ok({ conversationId: 'c1', status: 'pending_human', rows: [] }),
  });
  await waitFor(() => {
    expect(result.current.phase).toBe('waiting');
  });
  await act(() => {
    result.current.send('Are you there?');
  });
  await waitFor(() => {
    expect(result.current.busy).toBe(false);
  });
  expect(sent).toHaveLength(0);
  expect(toPerson).toHaveBeenCalledWith(expect.anything(), 'c1', {
    content: 'Are you there?',
    client_id: 'cid1',
  });
  expect(result.current.thread.items[0]).toMatchObject({ delivery: 'sent', serverId: 'm-route' });
});

it('a failed direct message is marked not sent', async () => {
  const { result, toPerson } = await setup({
    thread: ok({ conversationId: 'c1', status: 'active_human', rows: [] }),
  });
  toPerson.mockResolvedValueOnce(err({ kind: 'network' }));
  await waitFor(() => {
    expect(result.current.phase).toBe('human');
  });
  await act(() => {
    result.current.send('Hello?');
  });
  await waitFor(() => {
    expect(result.current.busy).toBe(false);
  });
  expect(result.current.thread.items[0]).toMatchObject({
    delivery: 'failed',
    failNote: SUPPORT_UNREACHABLE,
  });
});

it('live: agent messages and status arrive, a closed chat starts a new conversation', async () => {
  const { result, sent, live } = await setup({
    thread: ok({ conversationId: 'c1', status: 'pending_human', rows: [] }),
  });
  await waitFor(() => {
    expect(live()).not.toBeNull();
  });
  await act(() => {
    live()?.onStatus('active_human');
    live()?.onMessage({
      id: 'm5',
      role: 'agent',
      content: 'I can help',
      createdAt: '2026-12-21T10:00:00Z',
    });
    live()?.onMessage({
      id: 'm5',
      role: 'agent',
      content: 'I can help',
      createdAt: '2026-12-21T10:00:00Z',
    });
  });
  await waitFor(() => {
    expect(result.current.phase).toBe('human');
  });
  expect(messages(result)).toEqual([['agent', 'I can help', 'sent']]);
  await act(() => {
    live()?.onConnected(false);
  });
  await waitFor(() => {
    expect(result.current.livePaused).toBe(true);
  });
  await act(() => {
    live()?.onStatus('resolved');
  });
  await waitFor(() => {
    expect(result.current.phase).toBe('closed');
  });
  await act(() => {
    result.current.send('New question');
  });
  await waitFor(() => {
    expect(result.current.busy).toBe(false);
  });
  expect(sent[0]).toMatchObject({
    conversationId: null,
    messages: [{ role: 'user', content: 'New question' }],
  });
  expect(messages(result)).toEqual([
    ['user', 'New question', 'sent'],
    ['assistant', 'Hello', 'sent'],
  ]);
});

it('a failed load is an error, not an empty chat', async () => {
  const { result } = await setup({ thread: err({ kind: 'network' }) });
  await waitFor(() => {
    expect(result.current.loadFailed).toBe(true);
  });
});

it('with no signal the chat says it couldn’t load, never loading forever', async () => {
  onlineManager.setOnline(false);
  const { result } = await setup();
  expect(result.current.loading).toBe(false);
  expect(result.current.loadFailed).toBe(true);
  onlineManager.setOnline(true);
});

const C = 'c1';
const at = (m: number) => `2026-12-21T10:0${String(m)}:00Z`;
const idle = async (result: { current: ReturnType<typeof useNora> }) => {
  await waitFor(() => {
    expect(result.current.busy).toBe(false);
  });
};

describe('the route’s own failure flags', () => {
  it.each([
    ['timeout', { reply: 'The response took too long.', timeout: true, conversationId: C }],
    ['error', { reply: 'Our assistant is unavailable.', error: true, conversationId: C }],
  ] as const)('%s: Not sent with the server’s text', async (_name, reply) => {
    const { result, thread } = await setup({ replies: [ok(reply)] });
    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });
    await act(() => {
      result.current.send('Hi');
    });
    await idle(result);
    expect(result.current.thread.items[0]).toMatchObject({
      delivery: 'failed',
      failNote: reply.reply,
    });
    expect(result.current.thread.conversationId).toBe(C);
    // The thread was re-read to look for a copy the server kept.
    expect(thread).toHaveBeenLastCalledWith('u1', C);
  });
});

describe('no duplicate after a failed send', () => {
  it('a copy the server kept makes the message sent, with its reply', async () => {
    const { result, thread } = await setup({
      replies: [ok({ reply: 'Too long', timeout: true, conversationId: C })],
    });
    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });
    thread.mockResolvedValueOnce(
      ok({
        conversationId: C,
        status: 'bot',
        rows: [
          { id: 's1', role: 'user', content: 'Hi', createdAt: at(1) },
          { id: 's2', role: 'assistant', content: 'Hello late', createdAt: at(2) },
        ],
      }),
    );
    await act(() => {
      result.current.send('Hi');
    });
    await idle(result);
    expect(messages(result)).toEqual([
      ['user', 'Hi', 'sent'],
      ['assistant', 'Hello late', 'sent'],
    ]);
  });

  it('the handoff message is checked the same way', async () => {
    const { result, thread, handOff } = await setup({
      replies: [ok({ reply: 'Too long', timeout: true, conversationId: C })],
    });
    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });
    thread.mockResolvedValueOnce(
      ok({
        conversationId: C,
        status: 'bot',
        rows: [{ id: 's1', role: 'user', content: HANDOFF_MESSAGE, createdAt: at(1) }],
      }),
    );
    await act(() => {
      result.current.handOff();
    });
    await waitFor(() => {
      expect(result.current.phase).toBe('waiting');
    });
    expect(handOff).toHaveBeenCalledWith(expect.anything(), C);
    expect(result.current.thread.items[0]).toMatchObject({ delivery: 'sent', serverId: 's1' });
  });

  it('a read landing during the send never leaves a Not sent duplicate', async () => {
    const { result, thread, release } = await setup({
      thread: ok({ conversationId: C, status: 'bot', rows: [] }),
      hold: true,
    });
    await waitFor(() => {
      expect(result.current.thread.conversationId).toBe(C);
    });
    await act(() => {
      result.current.send('Hi');
    });
    thread.mockResolvedValueOnce(
      ok({
        conversationId: C,
        status: 'bot',
        rows: [{ id: 's1', role: 'user', content: 'Hi', createdAt: at(1) }],
      }),
    );
    await act(async () => {
      result.current.reload();
      await Promise.resolve();
    });
    await waitFor(() => {
      expect(result.current.thread.items[0]).toMatchObject({ serverId: 's1' });
    });
    await act(() => {
      release(err({ kind: 'timeout' }));
    });
    await idle(result);
    const users = result.current.thread.items.filter(
      (it) => it.kind === 'message' && it.role === 'user',
    );
    expect(users).toHaveLength(1);
    expect(users[0]).toMatchObject({ delivery: 'sent', serverId: 's1' });
    expect(screenNotice(result)).toEqual([NORA_UNREACHABLE]);
  });

  it('a send answered while a read is in flight keeps both', async () => {
    const { result, thread } = await setup({
      thread: ok({ conversationId: C, status: 'bot', rows: [] }),
    });
    await waitFor(() => {
      expect(result.current.thread.conversationId).toBe(C);
    });
    let finishRead: (v: Result<Thread, ApiError>) => void = () => undefined;
    thread.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finishRead = resolve;
        }),
    );
    await act(async () => {
      result.current.reload();
      await Promise.resolve();
    });
    await act(() => {
      result.current.send('Hi');
    });
    await idle(result);
    await act(() => {
      finishRead(ok({ conversationId: C, status: 'bot', rows: [] }));
    });
    await waitFor(() => {
      expect(messages(result)).toEqual([
        ['user', 'Hi', 'sent'],
        ['assistant', 'Hello', 'sent'],
      ]);
    });
  });
});

function screenNotice(r: { current: ReturnType<typeof useNora> }) {
  return r.current.thread.items.flatMap((it) => (it.kind === 'notice' ? [it.text] : []));
}

it('Try again after the chat closed starts a new conversation', async () => {
  const { result, live, sent } = await setup({
    thread: ok({ conversationId: C, status: 'bot', rows: [] }),
    replies: [err({ kind: 'network' })],
  });
  await waitFor(() => {
    expect(live()).not.toBeNull();
  });
  await act(() => {
    result.current.send('Hi');
  });
  await idle(result);
  await act(() => {
    live()?.onStatus('resolved');
  });
  await waitFor(() => {
    expect(result.current.phase).toBe('closed');
  });
  await act(() => {
    result.current.retry('k1');
  });
  await idle(result);
  expect(sent[1]).toMatchObject({
    conversationId: null,
    messages: [{ role: 'user', content: 'Hi' }],
  });
  expect(result.current.phase).toBe('bot');
  expect(messages(result)).toEqual([
    ['user', 'Hi', 'sent'],
    ['assistant', 'Hello', 'sent'],
  ]);
});

it('a rate-limited handoff with no conversation shows the limit, not a support failure', async () => {
  const { result, handOff } = await setup({
    replies: [ok({ reply: 'Limit reached.', limitReached: true })],
  });
  await waitFor(() => {
    expect(result.current.loading).toBe(false);
  });
  await act(() => {
    result.current.handOff();
  });
  await idle(result);
  expect(result.current.limited).toBe(true);
  expect(result.current.handoffFailed).toBe(false);
  expect(handOff).not.toHaveBeenCalled();
});

it('Realtime stops on unmount and when the conversation changes', async () => {
  const { result, live, stopped, subscribed, unmount } = await setup({
    thread: ok({ conversationId: C, status: 'active_human', rows: [] }),
    replies: [ok({ reply: 'Hello', conversationId: 'c2' })],
  });
  await waitFor(() => {
    expect(live()).not.toBeNull();
  });
  await act(() => {
    live()?.onStatus('resolved');
  });
  await act(() => {
    result.current.send('New one');
  });
  await idle(result);
  // The closed conversation was left; the new one joined.
  expect(stopped).toEqual([C]);
  expect(subscribed).toEqual([C, 'c2']);
  await unmount();
  expect(stopped).toEqual([C, 'c2']);
});

describe('polling while a person has the chat', () => {
  let appListeners: ((s: AppStateStatus) => void)[] = [];
  const startState = AppState.currentState;
  beforeEach(() => {
    jest.useFakeTimers();
    AppState.currentState = 'active';
    appListeners = [];
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, fn) => {
      appListeners.push(fn);
      return {
        remove: () => {
          appListeners = appListeners.filter((f) => f !== fn);
        },
      };
    });
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
    AppState.currentState = startState;
  });

  it('stops in the background and starts again in the foreground', async () => {
    const { result, thread } = await setup({
      thread: ok({ conversationId: C, status: 'active_human', rows: [] }),
    });
    await waitFor(() => {
      expect(result.current.phase).toBe('human');
    });
    await act(() => {
      for (const f of appListeners) f('background');
    });
    const calls = thread.mock.calls.length;
    await act(async () => {
      await jest.advanceTimersByTimeAsync(90_000);
    });
    expect(thread.mock.calls.length).toBe(calls);
    await act(() => {
      for (const f of appListeners) f('active');
    });
    // The foreground refetch, then the poll again.
    const back = thread.mock.calls.length;
    expect(back).toBe(calls + 1);
    await act(async () => {
      await jest.advanceTimersByTimeAsync(30_000);
    });
    expect(thread.mock.calls.length).toBe(back + 1);
  });

  it('re-reads every 30 s while waiting, and stops on unmount', async () => {
    const { result, thread, unmount } = await setup({
      thread: ok({ conversationId: C, status: 'pending_human', rows: [] }),
    });
    await waitFor(() => {
      expect(result.current.phase).toBe('waiting');
    });
    const calls = thread.mock.calls.length;
    await act(async () => {
      await jest.advanceTimersByTimeAsync(30_000);
    });
    expect(thread.mock.calls.length).toBe(calls + 1);
    await unmount();
    await act(async () => {
      await jest.advanceTimersByTimeAsync(60_000);
    });
    expect(thread.mock.calls.length).toBe(calls + 1);
  });

  it('never polls while Nora answers', async () => {
    const { result, thread } = await setup({
      thread: ok({ conversationId: C, status: 'bot', rows: [] }),
    });
    await waitFor(() => {
      expect(result.current.thread.conversationId).toBe(C);
    });
    const calls = thread.mock.calls.length;
    await act(async () => {
      await jest.advanceTimersByTimeAsync(90_000);
    });
    expect(thread.mock.calls.length).toBe(calls);
  });
});

describe('the support routes (web PR 287)', () => {
  it('handoff goes through the route', async () => {
    const { result, handOff } = await setup({
      thread: ok({ conversationId: C, status: 'bot', rows: [] }),
    });
    handOff.mockResolvedValueOnce(ok({ status: 'pending_human' }));
    await waitFor(() => {
      expect(result.current.thread.conversationId).toBe(C);
    });
    await act(() => {
      result.current.handOff();
    });
    await waitFor(() => {
      expect(result.current.phase).toBe('waiting');
    });
    expect(handOff).toHaveBeenCalledWith(expect.anything(), C);
  });

  it('a person already has it: the handoff answers their status', async () => {
    const { result, handOff } = await setup({
      thread: ok({ conversationId: C, status: 'bot', rows: [] }),
    });
    handOff.mockResolvedValueOnce(ok({ status: 'active_human' }));
    await waitFor(() => {
      expect(result.current.thread.conversationId).toBe(C);
    });
    await act(() => {
      result.current.handOff();
    });
    await waitFor(() => {
      expect(result.current.phase).toBe('human');
    });
  });

  it('409 resolved, confirmed by a read: a new conversation through Nora, then one more handoff', async () => {
    const { result, handOff, sent, thread } = await setup({
      // The first read, then the read that confirms it closed.
      threads: [
        ok({ conversationId: C, status: 'bot', rows: [] }),
        ok({ conversationId: C, status: 'resolved', rows: [] }),
      ],
      replies: [ok({ reply: 'Hello', conversationId: 'c2' })],
    });
    handOff
      .mockResolvedValueOnce(
        err({ kind: 'conflict', code: 'wrong_status', body: { status: 'resolved' } }),
      )
      .mockResolvedValueOnce(ok({ status: 'pending_human' }));
    await waitFor(() => {
      expect(result.current.thread.conversationId).toBe(C);
    });
    await act(() => {
      result.current.handOff();
    });
    await waitFor(() => {
      expect(result.current.phase).toBe('waiting');
    });
    expect(sent[0]).toMatchObject({
      conversationId: null,
      messages: [{ role: 'user', content: HANDOFF_MESSAGE }],
    });
    expect(handOff.mock.calls.map((c) => c[1])).toEqual([C, 'c2']);
    expect(thread).toHaveBeenCalledWith('u1', C);
    expect(result.current.thread.conversationId).toBe('c2');
    expect(result.current.handoffFailed).toBe(false);
  });

  it.each([
    ['rate limited', { kind: 'rateLimited' } as const],
    ['unavailable', { kind: 'unavailable', status: 503 } as const],
    ['signed out', { kind: 'auth' } as const],
  ])('a %s handoff is "couldn’t reach support", never a refusal', async (_n, e) => {
    const { result, handOff } = await setup({
      thread: ok({ conversationId: C, status: 'bot', rows: [] }),
    });
    handOff.mockResolvedValueOnce(err(e));
    await waitFor(() => {
      expect(result.current.thread.conversationId).toBe(C);
    });
    await act(() => {
      result.current.handOff();
    });
    await waitFor(() => {
      expect(result.current.handoffFailed).toBe(true);
    });
    expect(result.current.phase).toBe('bot');
  });

  it('a message to a person goes through the route with a client_id, kept on retry', async () => {
    const { result, toPerson } = await setup({
      thread: ok({ conversationId: C, status: 'active_human', rows: [] }),
    });
    toPerson
      .mockResolvedValueOnce(err({ kind: 'network' }))
      .mockResolvedValueOnce(ok({ id: 'm-route' }));
    await waitFor(() => {
      expect(result.current.phase).toBe('human');
    });
    await act(() => {
      result.current.send('Hello?');
    });
    await idle(result);
    expect(result.current.thread.items[0]).toMatchObject({
      delivery: 'failed',
      failNote: SUPPORT_UNREACHABLE,
    });
    await act(() => {
      result.current.retry('k1');
    });
    await idle(result);
    expect(toPerson.mock.calls.map((c) => [c[1], c[2]])).toEqual([
      [C, { content: 'Hello?', client_id: 'cid1' }],
      [C, { content: 'Hello?', client_id: 'cid1' }],
    ]);
    expect(result.current.thread.items[0]).toMatchObject({
      delivery: 'sent',
      serverId: 'm-route',
    });
  });

  it('a read that finds our client_id makes a failed message sent, no duplicate', async () => {
    const { result, toPerson, thread } = await setup({
      thread: ok({ conversationId: C, status: 'active_human', rows: [] }),
    });
    toPerson.mockResolvedValueOnce(err({ kind: 'timeout' }));
    await waitFor(() => {
      expect(result.current.phase).toBe('human');
    });
    await act(() => {
      result.current.send('Hello?');
    });
    await idle(result);
    thread.mockResolvedValueOnce(
      ok({
        conversationId: C,
        status: 'active_human',
        rows: [{ id: 's1', role: 'user', content: 'Hello?', createdAt: at(1), clientId: 'cid1' }],
      }),
    );
    await act(async () => {
      result.current.reload();
      await Promise.resolve();
    });
    await waitFor(() => {
      expect(messages(result)).toEqual([['user', 'Hello?', 'sent']]);
    });
  });

  it('409 bot: not sent, and the chat is Nora’s again', async () => {
    const { result, toPerson } = await setup({
      thread: ok({ conversationId: C, status: 'pending_human', rows: [] }),
    });
    toPerson.mockResolvedValueOnce(
      err({ kind: 'conflict', code: 'wrong_status', body: { status: 'bot' } }),
    );
    await waitFor(() => {
      expect(result.current.phase).toBe('waiting');
    });
    await act(() => {
      result.current.send('Hello?');
    });
    await idle(result);
    expect(result.current.phase).toBe('bot');
    expect(result.current.thread.items[0]).toMatchObject({ delivery: 'failed' });
  });

  it('human_has_chat: the message is sent, no empty bubble, waiting for the person', async () => {
    const { result, thread } = await setup({
      thread: ok({ conversationId: C, status: 'bot', rows: [] }),
      replies: [ok({ reply: null, conversationId: C, code: 'human_has_chat' })],
    });
    await waitFor(() => {
      expect(result.current.thread.conversationId).toBe(C);
    });
    thread.mockResolvedValue(
      ok({
        conversationId: C,
        status: 'active_human',
        rows: [{ id: 's1', role: 'user', content: 'Hi', createdAt: at(1) }],
        assignedName: 'Ada',
      }),
    );
    await act(() => {
      result.current.send('Hi');
    });
    await idle(result);
    await waitFor(() => {
      expect(result.current.phase).toBe('human');
    });
    expect(messages(result)).toEqual([['user', 'Hi', 'sent']]);
    expect(result.current.assignedName).toBe('Ada');
  });

  it('feature_off: the server’s text, then no more sends to Nora; a person can still be asked', async () => {
    const { result, sent } = await setup({
      replies: [ok({ reply: 'Nora is resting.', conversationId: C, code: 'feature_off' })],
    });
    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });
    await act(() => {
      result.current.send('Hi');
    });
    await idle(result);
    expect(messages(result)).toEqual([
      ['user', 'Hi', 'sent'],
      ['assistant', 'Nora is resting.', 'sent'],
    ]);
    expect(result.current.off).toBe(true);
    expect(result.current.canSend).toBe(false);
    expect(result.current.send('Again')).toBe(false);
    expect(sent).toHaveLength(1);
    await act(() => {
      result.current.handOff();
    });
    await waitFor(() => {
      expect(result.current.phase).toBe('waiting');
    });
    expect(result.current.off).toBe(false);
    expect(result.current.canSend).toBe(true);
  });

  it('Realtime names the agent', async () => {
    const { result, live } = await setup({
      thread: ok({ conversationId: C, status: 'pending_human', rows: [] }),
    });
    await waitFor(() => {
      expect(live()).not.toBeNull();
    });
    await act(() => {
      live()?.onStatus('active_human', 'Ada');
    });
    await waitFor(() => {
      expect(result.current.assignedName).toBe('Ada');
    });
  });
});

describe('round 1: the route’s word is checked before closing', () => {
  it('a handoff 404 not_found the read doesn’t confirm is a failure, the chat stays open', async () => {
    const { result, handOff, sent } = await setup({
      thread: ok({ conversationId: C, status: 'bot', rows: [] }),
    });
    handOff.mockResolvedValueOnce(err({ kind: 'notFound', code: 'not_found' }));
    await waitFor(() => {
      expect(result.current.thread.conversationId).toBe(C);
    });
    await act(() => {
      result.current.handOff();
    });
    await waitFor(() => {
      expect(result.current.handoffFailed).toBe(true);
    });
    expect(result.current.phase).toBe('bot');
    expect(result.current.thread.conversationId).toBe(C);
    expect(sent).toHaveLength(0);
  });

  it('a message 404 not_found: closed only when the read finds nothing', async () => {
    const { result, toPerson } = await setup({
      threads: [ok({ conversationId: C, status: 'active_human', rows: [] }), ok(EMPTY)],
    });
    toPerson.mockResolvedValueOnce(err({ kind: 'notFound', code: 'not_found' }));
    await waitFor(() => {
      expect(result.current.phase).toBe('human');
    });
    await act(() => {
      result.current.send('Hello?');
    });
    await idle(result);
    expect(result.current.phase).toBe('closed');
    expect(result.current.thread.items[0]).toMatchObject({ delivery: 'failed' });
  });

  it('a message 404 not_found the read contradicts: Not sent, to try again', async () => {
    const { result, toPerson } = await setup({
      thread: ok({ conversationId: C, status: 'active_human', rows: [] }),
    });
    toPerson.mockResolvedValueOnce(err({ kind: 'notFound', code: 'not_found' }));
    await waitFor(() => {
      expect(result.current.phase).toBe('human');
    });
    await act(() => {
      result.current.send('Hello?');
    });
    await idle(result);
    expect(result.current.phase).toBe('human');
    expect(result.current.thread.items[0]).toMatchObject({
      delivery: 'failed',
      failNote: SUPPORT_UNREACHABLE,
    });
  });

  it('a Realtime null clears the agent’s name', async () => {
    const { result, live } = await setup({
      thread: ok({ conversationId: C, status: 'active_human', rows: [], assignedName: 'Ada' }),
    });
    await waitFor(() => {
      expect(result.current.assignedName).toBe('Ada');
    });
    await act(() => {
      live()?.onStatus('active_human');
    });
    expect(result.current.assignedName).toBe('Ada');
    await act(() => {
      live()?.onStatus('pending_human', null);
    });
    await waitFor(() => {
      expect(result.current.assignedName).toBeNull();
    });
  });
});

describe('opening a conversation from a notification', () => {
  it('reads that conversation, not the newest', async () => {
    const { result, thread } = await setup({
      open: 'c7',
      thread: ok({ conversationId: 'c7', status: 'resolved', rows: [] }),
    });
    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });
    expect(thread).toHaveBeenCalledWith('u1', 'c7');
    expect(result.current.thread.conversationId).toBe('c7');
    expect(result.current.phase).toBe('closed');
  });

  it('one that isn’t readable (not mine, or gone) shows the newest open one instead', async () => {
    const { result, thread } = await setup({
      open: 'c7',
      threads: [ok(EMPTY), ok({ conversationId: C, status: 'bot', rows: [] })],
    });
    await waitFor(() => {
      expect(result.current.thread.conversationId).toBe(C);
    });
    expect(thread.mock.calls.map((c) => c[1])).toEqual(['c7', null]);
  });
});

describe('a notification tapped during a send', () => {
  it('waits for the send to end, then switches; the answer lands where it was sent', async () => {
    const { result, rerender, release, thread } = await setup({
      thread: ok({ conversationId: C, status: 'bot', rows: [] }),
      hold: true,
    });
    await waitFor(() => {
      expect(result.current.thread.conversationId).toBe(C);
    });
    await act(() => {
      result.current.send('Hi');
    });
    thread.mockResolvedValue(ok({ conversationId: 'c7', status: 'active_human', rows: [] }));
    await rerender({ open: 'c7' });
    // Not switched mid-send: the message is still on screen.
    expect(result.current.thread.conversationId).toBe(C);
    expect(messages(result)).toEqual([['user', 'Hi', 'sending']]);
    await act(() => {
      release(ok({ reply: 'Hello', conversationId: C }));
    });
    await idle(result);
    await waitFor(() => {
      expect(result.current.thread.conversationId).toBe('c7');
    });
    await waitFor(() => {
      expect(result.current.phase).toBe('human');
    });
    expect(result.current.thread.items).toEqual([]);
    expect(thread).toHaveBeenLastCalledWith('u1', 'c7');
  });
});
