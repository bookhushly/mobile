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
  freshIfClosed,
  phaseOf,
  sendOutcome,
  sendsVia,
  setDelivery,
  setServerId,
  userMessage,
  type NoraThread,
} from '@/features/customer/domain/nora';
import { CustomerLoadError, customerKeys } from '@/features/customer/hooks/customerKeys';
import { noraSessionId } from '@/features/customer/hooks/noraSession';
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

/**
 * The Nora chat for a signed-in customer. The thread lives in the query cache (memory only, cleared
 * with every customer query when customer mode is left). Message text is never logged.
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

  const q = useQuery({
    queryKey: key,
    // Re-read the conversation on screen (or find the newest open one), then fold the rows into
    // what is already shown, read at the end so a send during the fetch isn't lost.
    queryFn: async (): Promise<NoraThread> => {
      const asked = current().conversationId;
      const r = await deps.db.thread(userId, asked);
      if (!r.ok) throw new CustomerLoadError(r.error);
      const now = current();
      // A new conversation started while this was in flight: keep it.
      if (now.conversationId !== asked) return now;
      return {
        ...now,
        conversationId: r.value.conversationId ?? now.conversationId,
        status: r.value.status ?? now.status,
        items: addServerRows(now.items, r.value.rows),
      };
    },
    staleTime: Infinity,
    enabled: userId !== '',
  });
  const thread = q.data ?? EMPTY_THREAD;
  const conversationId = thread.conversationId;
  const { refetch } = q;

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
    setTyping(true);
    try {
      const history = t.items.filter((it) => it.key !== k);
      const r = await deps.send(api, {
        messages: chatWindow(history, text),
        conversationId: t.conversationId,
        sessionId: await deps.sessionId(),
      });
      const o = sendOutcome(r);
      update((n) => applyOutcome(n, k, o, NORA_UNREACHABLE));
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

  const phase = phaseOf(thread.status);
  const toNora = sendsVia(phase) === 'route';
  const canSend = !busy && !(toNora && thread.limited && phase !== 'closed');

  /** Adds the message and sends it; false when nothing was sent (empty, busy, limited). */
  function send(raw: string): boolean {
    const text = cleanDraft(raw);
    if (text === '' || inFlight.current || !canSend) return false;
    update(freshIfClosed);
    const k = deps.newKey();
    update((t) => ({ ...t, items: [...t.items, userMessage(k, text)] }));
    void run(() => deliver(k, text));
    return true;
  }

  /** Try again on a message marked "Not sent": the same text, once, on request only. */
  function retry(k: string): void {
    if (inFlight.current || !canSend) return;
    const m = current().items.find((it) => it.kind === 'message' && it.key === k);
    if (m === undefined || m.kind !== 'message' || m.delivery !== 'failed') return;
    update((t) => ({ ...t, items: setDelivery(t.items, k, 'sending') }));
    void run(() => deliver(k, m.content));
  }

  /** Talk to a person; with no conversation yet, the first message creates one. */
  function handOff(): void {
    if (inFlight.current) return;
    setHandoffFailed(false);
    void run(async () => {
      update(freshIfClosed);
      if (current().conversationId === null) {
        const k = deps.newKey();
        update((t) => ({ ...t, items: [...t.items, userMessage(k, HANDOFF_MESSAGE)] }));
        await deliver(k, HANDOFF_MESSAGE);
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
    loading: q.isPending,
    loadFailed: q.isError && q.data === undefined,
    reload: () => {
      void refetch();
    },
    busy,
    typing,
    canSend,
    /** Sending to Nora is stopped for the hour (a person can still be reached). */
    limited: toNora && thread.limited && phase !== 'closed',
    handoffFailed,
    livePaused: conversationId !== null && live === 'down',
    send,
    retry,
    handOff,
  };
}
