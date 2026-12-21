import { useQuery, useQueryClient } from '@tanstack/react-query';
import * as Crypto from 'expo-crypto';
import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { sendToNora } from '@/features/customer/api/noraApi';
import { noraDb, type NoraDb } from '@/features/customer/api/noraDb';
import { subscribeNora } from '@/features/customer/api/noraLive';
import {
  addServerRows,
  applyOutcome,
  chatWindow,
  cleanDraft,
  EMPTY_THREAD,
  foldThread,
  freshIfClosed,
  phaseOf,
  recoverFailed,
  sendOutcome,
  sendsVia,
  setDelivery,
  setServerId,
  userMessage,
  type ChatMessage,
  type NoraThread,
  type SendOutcome,
} from '@/features/customer/domain/nora';
import { CustomerLoadError, customerKeys } from '@/features/customer/hooks/customerKeys';
import { noraSessionId } from '@/features/customer/hooks/noraSession';
import { useNoraPoll } from '@/features/customer/hooks/useNoraPoll';
import {
  HANDOFF_MESSAGE,
  NORA_UNREACHABLE,
  SUPPORT_UNREACHABLE,
} from '@/features/customer/ui/noraWords';
import { api } from '@/shared/api/instance';

export type NoraDeps = {
  db: NoraDb;
  send: typeof sendToNora;
  subscribe: typeof subscribeNora;
  sessionId: () => Promise<string>;
  newKey: () => string;
};
const LIVE: NoraDeps = {
  db: noraDb,
  send: sendToNora,
  subscribe: subscribeNora,
  sessionId: noraSessionId,
  newKey: () => `local-${Crypto.randomUUID()}`,
};

const serverIds = (t: NoraThread): Set<string> =>
  new Set(
    t.items.flatMap((it) => (it.kind === 'message' && it.serverId !== null ? [it.serverId] : [])),
  );
const find = (t: NoraThread, k: string): ChatMessage | null => {
  const m = t.items.find((it) => it.kind === 'message' && it.key === k);
  return m !== undefined && m.kind === 'message' ? m : null;
};
/** Sending to Nora is stopped for the hour; a closed chat starts over, so it isn't. */
const blocked = (t: NoraThread) =>
  t.limited && sendsVia(phaseOf(t.status)) === 'route' && t.status !== 'resolved';

/**
 * The Nora chat for a signed-in customer. The thread lives in the query cache (memory only,
 * cleared with every customer query when customer mode is left) and is only ever changed through
 * `setQueryData` updaters, so a server read and a send never overwrite each other. Message text is
 * never logged.
 */
export function useNora(userId: string, deps: NoraDeps = LIVE) {
  const qc = useQueryClient();
  const key = customerKeys.nora(userId);
  const [busy, setBusy] = useState(false);
  const [typing, setTyping] = useState(false);
  const [handoffFailed, setHandoffFailed] = useState(false);
  const [live, setLive] = useState<'up' | 'down' | 'off'>('off');
  // Guards double taps between a press and the re-render that disables the control.
  const inFlight = useRef(false);

  const current = () => qc.getQueryData<NoraThread>(key) ?? EMPTY_THREAD;
  const update = (f: (t: NoraThread) => NoraThread) => {
    qc.setQueryData<NoraThread>(key, (t) => f(t ?? EMPTY_THREAD));
  };

  // The thread itself: never fetched, only written by the updaters below.
  const threadQ = useQuery({
    queryKey: key,
    queryFn: () => current(),
    initialData: EMPTY_THREAD,
    staleTime: Infinity,
  });
  // The server read: the conversation on screen re-read by id (or the newest open one), folded
  // into the thread in one updater against whatever the thread is by then.
  const read = useQuery({
    queryKey: customerKeys.noraRead(userId),
    queryFn: async () => {
      const asked = current().conversationId;
      const r = await deps.db.thread(userId, asked);
      if (!r.ok) throw new CustomerLoadError(r.error);
      update((t) => foldThread(t, asked, r.value));
      return r.value;
    },
    staleTime: Infinity,
    refetchOnMount: 'always',
    enabled: userId !== '',
  });
  const thread = threadQ.data;
  const conversationId = thread.conversationId;
  const phase = phaseOf(thread.status);
  const { refetch } = read;

  // Live updates while mounted, for the conversation on screen.
  useEffect(() => {
    if (conversationId === null) return;
    const mine = (f: (t: NoraThread) => NoraThread) => {
      qc.setQueryData<NoraThread>(key, (t) =>
        t !== undefined && t.conversationId === conversationId ? f(t) : t,
      );
    };
    const stop = deps.subscribe(conversationId, {
      onMessage: (m) => {
        mine((t) => ({ ...t, items: addServerRows(t.items, [m]) }));
      },
      onStatus: (s) => {
        mine((t) => ({ ...t, status: s }));
      },
      onConnected: (up) => {
        setLive(up ? 'up' : 'down');
        // A (re)join may have missed rows: catch up.
        if (up) void refetch();
      },
    });
    return () => {
      stop();
      setLive('off');
    };
    // `key` is rebuilt each render from `userId`; `deps` is fixed per mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversationId, userId, qc, refetch]);

  // Back in the foreground: refetch what arrived while away.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') void refetch();
    });
    return () => {
      sub.remove();
    };
  }, [refetch]);

  // With a person: a slow re-read as well, in case the socket dropped without saying so.
  useNoraPoll(conversationId !== null && (phase === 'waiting' || phase === 'human'), refetch);

  /** After a failed send: the server may have stored it; if so it becomes sent, never resent. */
  async function recover(k: string, before: ReadonlySet<string>): Promise<void> {
    const id = current().conversationId;
    if (id === null || find(current(), k)?.delivery !== 'failed') return;
    const r = await deps.db.thread(userId, id);
    if (!r.ok) return;
    update((t) => (t.conversationId === id ? recoverFailed(t, k, before, r.value.rows) : t));
  }

  /** Sends the message `k` (already on screen as sending). Never retried on its own. */
  async function deliver(k: string, text: string): Promise<void> {
    const t = current();
    if (sendsVia(phaseOf(t.status)) === 'insert' && t.conversationId !== null) {
      const r = await deps.db.insertUserMessage(t.conversationId, text);
      update((n) => ({
        ...n,
        items: r.ok
          ? setServerId(setDelivery(n.items, k, 'sent'), k, r.value)
          : setDelivery(n.items, k, 'failed', SUPPORT_UNREACHABLE),
      }));
      return;
    }
    const before = serverIds(t);
    const o = await ask(t, k, text);
    update((n) => applyOutcome(n, k, o, NORA_UNREACHABLE));
    if (o.kind === 'failed' || o.kind === 'unreachable') await recover(k, before);
  }

  /** One call to the route, with the typing line up meanwhile. */
  async function ask(t: NoraThread, k: string, text: string): Promise<SendOutcome> {
    setTyping(true);
    try {
      const history = t.items.filter((it) => it.key !== k);
      const r = await deps.send(api, {
        messages: chatWindow(history, text),
        conversationId: t.conversationId,
        sessionId: await deps.sessionId(),
      });
      return sendOutcome(r);
    } finally {
      setTyping(false);
    }
  }

  async function run(work: () => Promise<void>): Promise<void> {
    inFlight.current = true;
    setBusy(true);
    try {
      await work();
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  const canSend = !busy && !blocked(thread);

  /** Adds the message and sends it; false when nothing was sent (empty, busy, limited). */
  function send(raw: string): boolean {
    const text = cleanDraft(raw);
    if (text === '' || inFlight.current || busy || blocked(current())) return false;
    const k = deps.newKey();
    update((t) => {
      const f = freshIfClosed(t);
      return { ...f, items: [...f.items, userMessage(k, text)] };
    });
    void run(() => deliver(k, text));
    return true;
  }

  /** Try again on a message marked "Not sent": the same text, once, on request only. */
  function retry(k: string): void {
    if (inFlight.current || busy) return;
    const t = current();
    const m = find(t, k);
    if (m === null || m.delivery !== 'failed') return;
    const again: ChatMessage = { ...m, serverId: null, delivery: 'sending', failNote: null };
    if (t.status === 'resolved') {
      // That conversation is closed: the message starts a new one.
      update(() => ({ ...EMPTY_THREAD, items: [again] }));
    } else {
      if (blocked(t)) return;
      update((n) => ({ ...n, items: n.items.map((it) => (it.key === k ? again : it)) }));
    }
    void run(() => deliver(k, m.content));
  }

  /** Talk to a person; with no conversation yet, the first message creates one. */
  function handOff(): void {
    if (inFlight.current || busy) return;
    setHandoffFailed(false);
    void run(async () => {
      update(freshIfClosed);
      if (current().conversationId === null) {
        const k = deps.newKey();
        update((t) => ({ ...t, items: [...t.items, userMessage(k, HANDOFF_MESSAGE)] }));
        await deliver(k, HANDOFF_MESSAGE);
        // The hourly limit: its own line says what to do, not "couldn't reach support".
        if (current().limited) return;
      }
      const id = current().conversationId;
      const r = id === null ? null : await deps.db.handOff(id);
      if (r === null || !r.ok) {
        setHandoffFailed(true);
        return;
      }
      update((t) => (t.conversationId === id ? { ...t, status: 'pending_human' } : t));
    });
  }

  return {
    thread,
    phase,
    loading: read.isPending,
    loadFailed: read.isError && read.data === undefined,
    reload: () => {
      void refetch();
    },
    busy,
    typing,
    canSend,
    /** Sending to Nora is stopped for the hour (a person can still be reached). */
    limited: blocked(thread),
    handoffFailed,
    livePaused: conversationId !== null && live === 'down',
    send,
    retry,
    handOff,
  };
}
