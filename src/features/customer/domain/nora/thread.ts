import { addReply, setDelivery, type ChatItem } from './chat';
import { nextConversationId, type SendOutcome } from './reply';
import type { ConversationStatus } from './status';

/** Everything the chat screen shows, kept in memory only (TanStack Query's cache). */
export type NoraThread = {
  conversationId: string | null;
  status: ConversationStatus | null;
  items: readonly ChatItem[];
  /** The route's hourly limit was reached: no more messages to Nora on this screen. */
  limited: boolean;
};

export const EMPTY_THREAD: NoraThread = {
  conversationId: null,
  status: null,
  items: [],
  limited: false,
};

/** A resolved conversation ends the thread: the next message starts a new one. */
export function freshIfClosed(t: NoraThread): NoraThread {
  return t.status === 'resolved' ? EMPTY_THREAD : t;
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
    case 'failed':
      return { ...t, conversationId, status, items: setDelivery(t.items, key, 'failed', o.reply) };
    case 'unreachable':
      return { ...t, items: setDelivery(t.items, key, 'failed', unreachable) };
  }
}
