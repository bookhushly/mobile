import type { ApiError } from '@/shared/lib/errors';
import type { Result } from '@/shared/lib/result';

/** The route's answer: always HTTP 200, flags instead of statuses (BACKEND_STATUS §7). */
export type ChatReply = {
  reply: string;
  conversationId?: string | null;
  limitReached?: boolean;
  timeout?: boolean;
  error?: boolean;
};

export type SendOutcome =
  | { kind: 'answered'; reply: string; conversationId: string | null }
  | { kind: 'limit'; reply: string }
  | { kind: 'failed'; reply: string; conversationId: string | null }
  | { kind: 'unreachable' };

/**
 * Flags to an outcome. Any transport failure (a proxy 429/503, network, our own timeout, a body we
 * can't read) is "couldn't reach Nora", never a refusal.
 */
export function sendOutcome(r: Result<ChatReply, ApiError>): SendOutcome {
  if (!r.ok) return { kind: 'unreachable' };
  const b = r.value;
  if (b.limitReached === true) return { kind: 'limit', reply: b.reply };
  const conversationId = b.conversationId ?? null;
  if (b.timeout === true || b.error === true)
    return { kind: 'failed', reply: b.reply, conversationId };
  return { kind: 'answered', reply: b.reply, conversationId };
}

/** A conversation the route names replaces ours; none keeps what we had. */
export function nextConversationId(prev: string | null, o: SendOutcome): string | null {
  if (o.kind === 'answered' || o.kind === 'failed') return o.conversationId ?? prev;
  return prev;
}
