// Nora's message list, pure. A message has a stable `key` (local until the server names it) and
// the server's `serverId` once known, so a row that comes back over Realtime or a refetch is
// matched to the copy already on screen rather than shown twice.

export const NORA_MAX_CHARS = 500;
/** Turns of history sent to the route (it accepts any number; we cap it, BACKEND_STATUS §9 37c). */
export const NORA_WINDOW = 20;
/** The composer shows its counter from here. */
export const NORA_COUNTER_FROM = 400;

export type NoraRole = 'user' | 'assistant' | 'agent';
export type Delivery = 'sent' | 'sending' | 'failed';

export type ChatMessage = {
  kind: 'message';
  key: string;
  serverId: string | null;
  role: NoraRole;
  content: string;
  /** User messages from this device; everything from the server is `sent`. */
  delivery: Delivery;
  /** For `failed`: the line shown under it. */
  failNote: string | null;
};
/** A system line (the route's limit message). */
export type ChatNotice = { kind: 'notice'; key: string; text: string };
export type ChatItem = ChatMessage | ChatNotice;

export type ServerMessage = { id: string; role: NoraRole; content: string; createdAt: string };
export type WindowTurn = { role: 'user' | 'assistant'; content: string };

export function userMessage(key: string, content: string): ChatMessage {
  return {
    kind: 'message',
    key,
    serverId: null,
    role: 'user',
    content,
    delivery: 'sending',
    failNote: null,
  };
}

/** The draft as it may be sent: trimmed and at most 500 characters. */
export function cleanDraft(text: string): string {
  return text.trim().slice(0, NORA_MAX_CHARS);
}

/**
 * The route's `messages`: the last 20 sent turns plus the new user text, each cut to 500
 * characters, starting on a user turn and ending with the new one. Failed, sending and notice
 * items are never history.
 */
export function chatWindow(items: readonly ChatItem[], text: string): WindowTurn[] {
  const turns: WindowTurn[] = [];
  for (const it of items) {
    if (it.kind !== 'message' || it.delivery !== 'sent') continue;
    turns.push({
      role: it.role === 'user' ? 'user' : 'assistant',
      content: it.content.slice(0, NORA_MAX_CHARS),
    });
  }
  turns.push({ role: 'user', content: text.slice(0, NORA_MAX_CHARS) });
  const last = turns.slice(-NORA_WINDOW);
  const first = last.findIndex((t) => t.role === 'user');
  return last.slice(first);
}

export function setDelivery(
  items: readonly ChatItem[],
  key: string,
  delivery: Delivery,
  failNote: string | null = null,
): ChatItem[] {
  return items.map((it) =>
    it.kind === 'message' && it.key === key ? { ...it, delivery, failNote } : it,
  );
}

export function setServerId(items: readonly ChatItem[], key: string, serverId: string): ChatItem[] {
  return items.map((it) => (it.kind === 'message' && it.key === key ? { ...it, serverId } : it));
}

const same = (m: ChatMessage, role: NoraRole, content: string) =>
  m.role === role && m.content.trim() === content.trim();

/**
 * Rows from the server (a refetch or one Realtime INSERT), oldest first. A row already shown is
 * skipped; a local copy with the same role and text (not failed) takes its id; anything else is
 * added at the end.
 */
export function addServerRows(
  items: readonly ChatItem[],
  rows: readonly ServerMessage[],
): readonly ChatItem[] {
  let out: ChatItem[] | null = null;
  const sorted = [...rows].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  for (const r of sorted) {
    const list: readonly ChatItem[] = out ?? items;
    if (list.some((it) => it.kind === 'message' && it.serverId === r.id)) continue;
    const local = list.findIndex(
      (it) =>
        it.kind === 'message' &&
        it.serverId === null &&
        it.delivery !== 'failed' &&
        same(it, r.role, r.content),
    );
    if (local >= 0) {
      out = list.map((it, i) =>
        i === local && it.kind === 'message' ? { ...it, serverId: r.id } : it,
      );
    } else {
      out = [
        ...list,
        {
          kind: 'message',
          key: r.id,
          serverId: r.id,
          role: r.role,
          content: r.content,
          delivery: 'sent',
          failNote: null,
        },
      ];
    }
  }
  return out ?? items;
}

/**
 * Nora's answer over the route. Skipped when Realtime already delivered the same text after the
 * user's message.
 */
export function addReply(
  items: readonly ChatItem[],
  afterKey: string,
  reply: string,
): readonly ChatItem[] {
  const at = items.findIndex((it) => it.key === afterKey);
  const later = at < 0 ? [] : items.slice(at + 1);
  if (later.some((it) => it.kind === 'message' && same(it, 'assistant', reply))) return items;
  return [
    ...items,
    {
      kind: 'message',
      key: `${afterKey}:reply`,
      serverId: null,
      role: 'assistant',
      content: reply,
      delivery: 'sent',
      failNote: null,
    },
  ];
}
