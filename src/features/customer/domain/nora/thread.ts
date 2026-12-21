import {
  addReply,
  addServerRows,
  setDelivery,
  setServerId,
  type ChatItem,
  type ServerMessage,
} from './chat';
import { nextConversationId, type SendOutcome } from './reply';
import type { PersonSendOutcome } from './routes';
import type { ConversationStatus } from './status';

/** Everything the chat screen shows, kept in memory only (TanStack Query's cache). */
export type NoraThread = {
  conversationId: string | null;
  status: ConversationStatus | null;
  items: readonly ChatItem[];
  /** The route's hourly limit was reached: no more messages to Nora on this screen. */
  limited: boolean;
  /** Nora is switched off on the server (`feature_off`): no more messages to Nora here. */
  off: boolean;
  /** The first name of the person helping (`assigned_name`), when the server has one. */
  assignedName: string | null;
};

export const EMPTY_THREAD: NoraThread = {
  conversationId: null,
  status: null,
  items: [],
  limited: false,
  off: false,
  assignedName: null,
};

/** A resolved conversation ends the thread: the next message starts a new one. */
export function freshIfClosed(t: NoraThread): NoraThread {
  return t.status === 'resolved' ? EMPTY_THREAD : t;
}

/** A server read of one conversation (or of none). */
export type ThreadSnapshot = {
  conversationId: string | null;
  status: ConversationStatus | null;
  rows: readonly ServerMessage[];
  /** `undefined`: the read didn't say (an older database), so what we had is kept. */
  assignedName?: string | null;
};

/**
 * A server read folded into the thread on screen. `asked` is the conversation the read was for: if
 * another one started meanwhile, the read is stale and the thread stays as it is.
 */
export function foldThread(t: NoraThread, asked: string | null, s: ThreadSnapshot): NoraThread {
  if (t.conversationId !== asked) return t;
  return {
    ...t,
    conversationId: s.conversationId ?? t.conversationId,
    status: s.status ?? t.status,
    assignedName:
      s.conversationId === null || s.assignedName === undefined ? t.assignedName : s.assignedName,
    items: addServerRows(t.items, s.rows),
  };
}

/**
 * After a send that failed on our side: the server may have stored the message anyway. A user
 * row with the same text that wasn't there before sending (`before`: server ids already shown)
 * is taken as this message, now sent; then the rows (a reply that came back) are folded in.
 */
export function recoverFailed(
  t: NoraThread,
  key: string,
  before: ReadonlySet<string>,
  rows: readonly ServerMessage[],
): NoraThread {
  const shown = new Set(
    t.items.flatMap((it) => (it.kind === 'message' && it.serverId !== null ? [it.serverId] : [])),
  );
  const items = t.items.map((it) => {
    if (it.kind !== 'message' || it.key !== key || it.delivery !== 'failed') return it;
    const copy = rows.find(
      (r) =>
        r.role === 'user' &&
        !before.has(r.id) &&
        !shown.has(r.id) &&
        r.content.trim() === it.content.trim(),
    );
    return copy === undefined
      ? it
      : { ...it, serverId: copy.id, delivery: 'sent' as const, failNote: null };
  });
  return { ...t, items: addServerRows(items, rows) };
}

/** The message `key` was stored by the server (it has a server id), whatever the answer. */
function stored(t: NoraThread, key: string): boolean {
  return t.items.some((it) => it.kind === 'message' && it.key === key && it.serverId !== null);
}

/** The route's answer to the message `key`, applied to the thread. */
export function applyOutcome(
  t: NoraThread,
  key: string,
  o: SendOutcome,
  unreachable: string,
): NoraThread {
  const conversationId = nextConversationId(t.conversationId, o);
  const status = t.status ?? (conversationId === null ? null : 'bot');
  // A refetch during the send already found it on the server: never a "Not sent" duplicate. The
  // reason stays as a quiet line; the composer is the way to ask again.
  if ((o.kind === 'failed' || o.kind === 'unreachable') && stored(t, key)) {
    return {
      ...t,
      conversationId,
      status,
      items: [
        ...setDelivery(t.items, key, 'sent'),
        { kind: 'notice', key: `${key}:failed`, text: o.kind === 'failed' ? o.reply : unreachable },
      ],
    };
  }
  switch (o.kind) {
    case 'answered':
      return {
        ...t,
        conversationId,
        status,
        items: addReply(setDelivery(t.items, key, 'sent'), key, o.reply),
      };
    case 'limit':
      return {
        ...t,
        limited: true,
        items: [
          ...setDelivery(t.items, key, 'failed'),
          { kind: 'notice', key: `${key}:limit`, text: o.reply },
        ],
      };
    case 'human':
      // No conversation to wait on (the server named none): nothing to show it went anywhere.
      if (conversationId === null)
        return { ...t, items: setDelivery(t.items, key, 'failed', unreachable) };
      // A person took the chat meanwhile: the message was stored for them; no bubble from Nora.
      return {
        ...t,
        conversationId,
        status:
          t.status === 'pending_human' || t.status === 'active_human' ? t.status : 'pending_human',
        items: setDelivery(t.items, key, 'sent'),
      };
    case 'off':
      return {
        ...t,
        off: true,
        conversationId,
        status,
        items: addReply(setDelivery(t.items, key, 'sent'), key, o.reply),
      };
    case 'failed':
      return { ...t, conversationId, status, items: setDelivery(t.items, key, 'failed', o.reply) };
    case 'unreachable':
      return { ...t, items: setDelivery(t.items, key, 'failed', unreachable) };
  }
}

/**
 * The messages route's answer to the message `key`, sent on `conversationId`. `gone` only once a
 * read confirmed it. `changed`: the line under a message the chat moved away from.
 */
export function applyPersonSend(
  t: NoraThread,
  key: string,
  conversationId: string,
  o: PersonSendOutcome,
  notes: { unreachable: string; changed: string },
): NoraThread {
  const here = t.conversationId === conversationId;
  switch (o.kind) {
    case 'stored':
      return { ...t, items: setServerId(setDelivery(t.items, key, 'sent'), key, o.id) };
    case 'moved':
      // Back with Nora: Try again asks her. Closed: the status line says to start a new chat.
      return {
        ...t,
        status: here ? o.status : t.status,
        items: setDelivery(t.items, key, 'failed', o.status === 'bot' ? notes.changed : null),
      };
    case 'gone':
      // Not this user's any more: the next message starts a new conversation.
      return {
        ...t,
        status: here ? 'resolved' : t.status,
        items: setDelivery(t.items, key, 'failed'),
      };
    case 'failed':
      return { ...t, items: setDelivery(t.items, key, 'failed', notes.unreachable) };
  }
}
