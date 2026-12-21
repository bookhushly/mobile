// Nora's message list, pure. A message has a stable `key` (local until the server names it) and
// the server's `serverId` once known, so a row that comes back over Realtime or a refetch is
// matched to the copy already on screen rather than shown twice. A message to a person also has a
// `clientId` (minted once, reused on every retry), which the server stores and echoes.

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
  /** The idempotency key sent with a message to a person (`client_id`); user messages only. */
  clientId?: string;
};
/** A system line (the route's limit message). */
export type ChatNotice = { kind: 'notice'; key: string; text: string };
export type ChatItem = ChatMessage | ChatNotice;

export type ServerMessage = {
  id: string;
  role: NoraRole;
  content: string;
  createdAt: string;
  /** `client_id` where the server stored one (web PR 287); absent from older rows and servers. */
  clientId?: string | null;
};
export type WindowTurn = { role: 'user' | 'assistant'; content: string };

export function userMessage(key: string, content: string, clientId?: string): ChatMessage {
  return {
    kind: 'message',
    key,
    serverId: null,
    role: 'user',
    content,
    delivery: 'sending',
    failNote: null,
    ...(clientId === undefined ? {} : { clientId }),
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

/** The local copy a server row is: by `client_id` when the row has one, else by role and text. */
function localCopy(list: readonly ChatItem[], r: ServerMessage): number {
  const cid = r.clientId ?? null;
  if (cid !== null) {
    return list.findIndex(
      (it) => it.kind === 'message' && it.serverId === null && it.clientId === cid,
    );
  }
  return list.findIndex(
    (it) =>
      it.kind === 'message' &&
      it.serverId === null &&
      it.delivery !== 'failed' &&
      same(it, r.role, r.content),
  );
}

/**
 * Rows from the server (a refetch or one Realtime INSERT), oldest first. A row already shown is
 * skipped; the local copy it is (same `client_id`, or with none the same role and text and not
 * failed) takes its id and is sent (the server has it, whatever our side saw); anything else is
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
    const local = localCopy(list, r);
    if (local >= 0) {
      out = list.map((it, i) => {
        if (i !== local || it.kind !== 'message') return it;
        // Matched by `client_id`: stored, even if our request looked failed.
        return it.delivery === 'failed'
          ? { ...it, serverId: r.id, delivery: 'sent' as const, failNote: null }
          : { ...it, serverId: r.id };
      });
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
