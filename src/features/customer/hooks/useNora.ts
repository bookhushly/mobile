import { useQuery, useQueryClient } from '@tanstack/react-query';
import * as Crypto from 'expo-crypto';
import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { handOffRoute, sendToNora, sendToPerson } from '@/features/customer/api/noraApi';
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
  handoffOutcome,
  personSendOutcome,
  phaseOf,
  recoverFailed,
  sendOutcome,
  sendsVia,
  userMessage,
  applyPersonSend,
  type ChatMessage,
  type NoraThread,
  type SendOutcome,
} from '@/features/customer/domain/nora';
import { CustomerLoadError, customerKeys } from '@/features/customer/hooks/customerKeys';
import { loadFailed } from '@/features/customer/hooks/loadState';
import { noraSessionId } from '@/features/customer/hooks/noraSession';
import { useNoraPoll } from '@/features/customer/hooks/useNoraPoll';
import {
  CHAT_CHANGED,
  HANDOFF_MESSAGE,
  NORA_UNREACHABLE,
  SUPPORT_UNREACHABLE,
} from '@/features/customer/ui/noraWords';
import { api } from '@/shared/api/instance';

export type NoraDeps = {
  db: NoraDb;
  send: typeof sendToNora;
  handOff: typeof handOffRoute;
  toPerson: typeof sendToPerson;
  subscribe: typeof subscribeNora;
  sessionId: () => Promise<string>;
  newKey: () => string;
  /** A message's `client_id`: minted once, reused on every retry of it. */
  newClientId: () => string;
};
const LIVE: NoraDeps = {
  db: noraDb,
  send: sendToNora,
  handOff: handOffRoute,
  toPerson: sendToPerson,
  subscribe: subscribeNora,
  sessionId: noraSessionId,
  newKey: () => `local-${Crypto.randomUUID()}`,
  newClientId: () => Crypto.randomUUID(),
};
const PERSON_NOTES = { unreachable: SUPPORT_UNREACHABLE, changed: CHAT_CHANGED };

/**
 * The thread is still the one message `k` was sent from: it still shows `k`, on the conversation it
 * was sent on (or a new one the route started from none). A late answer never lands elsewhere.
 */
const sentHere = (t: NoraThread, k: string, sentOn: string | null): boolean =>
  t.items.some((it) => it.key === k) && (sentOn === null || t.conversationId === sentOn);
const serverIds = (t: NoraThread): Set<string> =>
  new Set(
    t.items.flatMap((it) => (it.kind === 'message' && it.serverId !== null ? [it.serverId] : [])),
  );
const find = (t: NoraThread, k: string): ChatMessage | null => {
  const m = t.items.find((it) => it.kind === 'message' && it.key === k);
  return m !== undefined && m.kind === 'message' ? m : null;
};
/** Messages to Nora are what's stopped; a closed chat starts over, so they aren't. */
const toNora = (t: NoraThread) =>
  sendsVia(phaseOf(t.status)) === 'route' && t.status !== 'resolved';
/** Sending to Nora is stopped: the hourly limit, or Nora switched off on the server. */
const blocked = (t: NoraThread) => (t.limited || t.off) && toNora(t);

/**
 * The Nora chat for a signed-in customer. The thread lives in the query cache (memory only,
 * cleared with every customer query when customer mode is left) and is only ever changed through
 * `setQueryData` updaters, so a server read and a send never overwrite each other. Message text is
 * never logged.
 */
export function useNora(userId: string, deps: NoraDeps = LIVE, open: string | null = null) {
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
  // A conversation named by a notification (`open`), switched to before the first read so the
  // screen never flashes another one. Kept until that read: if it finds the conversation isn't
  // this user's (or is gone), the newest open conversation is shown instead.
  const [openedFirst] = useState(() => {
    if (open === null || current().conversationId === open) return null;
    qc.setQueryData<NoraThread>(key, { ...EMPTY_THREAD, conversationId: open });
    return open;
  });
  const opened = useRef<string | null>(openedFirst);
  const switchTo = (id: string) => {
    opened.current = id;
    qc.setQueryData<NoraThread>(key, { ...EMPTY_THREAD, conversationId: id });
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
      const unreadable =
        asked !== null && asked === opened.current && r.value.conversationId === null;
      opened.current = null;
      if (!unreadable) {
        update((t) => foldThread(t, asked, r.value));
        return r.value;
      }
      update((t) => (t.conversationId === asked ? EMPTY_THREAD : t));
      const latest = await deps.db.thread(userId, null);
      if (!latest.ok) throw new CustomerLoadError(latest.error);
      update((t) => foldThread(t, null, latest.value));
      return latest.value;
    },
    staleTime: Infinity,
    refetchOnMount: 'always',
    enabled: userId !== '',
  });
  const thread = threadQ.data;
  const conversationId = thread.conversationId;
  const phase = phaseOf(thread.status);
  const { refetch } = read;

  // A notification tapped while the chat is already open on another conversation. Never in the
  // middle of a send or handoff (that would drop the message on screen): queued until it ends.
  const pendingOpen = useRef<string | null>(null);
  useEffect(() => {
    if (open === null || current().conversationId === open) return;
    if (inFlight.current) {
      pendingOpen.current = open;
      return;
    }
    switchTo(open);
    void refetch();
    // Only a new `open` switches; `current`/`switchTo` read the cache, `key` is rebuilt per render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, refetch]);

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
      onStatus: (s, assignedName) => {
        // `undefined`: the payload didn't say; `null`: nobody named any more.
        mine((t) => ({
          ...t,
          status: s,
          assignedName: assignedName === undefined ? t.assignedName : assignedName,
        }));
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

  /**
   * The route said the conversation is closed or not this user's: only a read of it by id that
   * agrees (resolved, or nothing found) closes it; a failed read does not.
   */
  async function confirmedClosed(id: string): Promise<boolean> {
    const r = await deps.db.thread(userId, id);
    return r.ok && (r.value.conversationId === null || r.value.status === 'resolved');
  }

  /** A message to the person who has the chat, through the messages route with its `client_id`. */
  async function toPerson(id: string, k: string, text: string): Promise<void> {
    const clientId = find(current(), k)?.clientId ?? deps.newClientId();
    let o = personSendOutcome(await deps.toPerson(api, id, { content: text, client_id: clientId }));
    if (o.kind === 'gone' && !(await confirmedClosed(id))) o = { kind: 'failed' };
    const answer = o;
    update((n) => (sentHere(n, k, id) ? applyPersonSend(n, k, id, answer, PERSON_NOTES) : n));
  }

  /** Sends the message `k` (already on screen as sending). Never retried on its own. */
  async function deliver(k: string, text: string): Promise<void> {
    const t = current();
    if (sendsVia(phaseOf(t.status)) === 'insert' && t.conversationId !== null) {
      await toPerson(t.conversationId, k, text);
      return;
    }
    const before = serverIds(t);
    const sentOn = t.conversationId;
    const o = await ask(t, k, text);
    update((n) => (sentHere(n, k, sentOn) ? applyOutcome(n, k, o, NORA_UNREACHABLE) : n));
    if (o.kind === 'failed' || o.kind === 'unreachable') await recover(k, before);
    // A person took the chat meanwhile: read where it stands now (waiting, or who has it).
    if (o.kind === 'human') void refetch();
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
      // A notification tapped meanwhile: now it can switch.
      const next = pendingOpen.current;
      pendingOpen.current = null;
      if (next !== null && current().conversationId !== next) {
        switchTo(next);
        void refetch();
      }
    }
  }

  const canSend = !busy && !blocked(thread);

  /** Adds the message and sends it; false when nothing was sent (empty, busy, limited). */
  function send(raw: string): boolean {
    const text = cleanDraft(raw);
    if (text === '' || inFlight.current || busy || blocked(current())) return false;
    const k = deps.newKey();
    const clientId = deps.newClientId();
    update((t) => {
      const f = freshIfClosed(t);
      return { ...f, items: [...f.items, userMessage(k, text, clientId)] };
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

  /**
   * One handoff of the conversation on screen, creating it first if there is none. `restart`: it
   * was closed (or isn't this user's) — the caller may start a new one and try once more.
   */
  async function handOffOnce(): Promise<'done' | 'failed' | 'restart'> {
    update(freshIfClosed);
    if (current().conversationId === null) {
      const k = deps.newKey();
      update((t) => ({
        ...t,
        items: [...t.items, userMessage(k, HANDOFF_MESSAGE, deps.newClientId())],
      }));
      await deliver(k, HANDOFF_MESSAGE);
      // The hourly limit: its own line says what to do, not "couldn't reach support".
      if (current().limited) return 'done';
    }
    const id = current().conversationId;
    if (id === null) return 'failed';
    const o = handoffOutcome(await deps.handOff(api, id));
    let status: 'pending_human' | 'active_human';
    switch (o.kind) {
      case 'handed':
        status = o.status === 'active_human' ? 'active_human' : 'pending_human';
        break;
      case 'restart':
        if (!(await confirmedClosed(id))) return 'failed';
        update((t) => (t.conversationId === id ? { ...t, status: 'resolved' } : t));
        return 'restart';
      case 'failed':
        return 'failed';
    }
    update((t) => (t.conversationId === id ? { ...t, status } : t));
    return 'done';
  }

  /** Talk to a person; with no conversation yet, the first message creates one. */
  function handOff(): void {
    if (inFlight.current || busy) return;
    setHandoffFailed(false);
    void run(async () => {
      let r = await handOffOnce();
      // Closed meanwhile: a new conversation through Nora, then the handoff, once.
      if (r === 'restart') r = await handOffOnce();
      if (r !== 'done') setHandoffFailed(true);
    });
  }

  return {
    thread,
    phase,
    loading: read.isPending && !loadFailed(read),
    loadFailed: loadFailed(read),
    reload: () => {
      void refetch();
    },
    busy,
    typing,
    canSend,
    /** Sending to Nora is stopped for the hour (a person can still be reached). */
    limited: thread.limited && toNora(thread),
    /** Nora is switched off on the server (a person can still be reached). */
    off: thread.off && toNora(thread),
    /** The first name of the person helping, when the server has one. */
    assignedName: thread.assignedName,
    handoffFailed,
    livePaused: conversationId !== null && live === 'down',
    send,
    retry,
    handOff,
  };
}
