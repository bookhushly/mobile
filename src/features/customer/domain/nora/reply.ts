import type { ApiError } from '@/shared/lib/errors';
import type { Result } from '@/shared/lib/result';

/**
 * The route's answer: always HTTP 200. Web #287 adds `code` (and `reply: null` with
 * `human_has_chat`); a server without it answers with the flags only (BACKEND_STATUS §7).
 */
export type ChatReply = {
  reply: string | null;
  conversationId?: string | null;
  code?: string;
  limitReached?: boolean;
  timeout?: boolean;
  error?: boolean;
};

export type SendOutcome =
  | { kind: 'answered'; reply: string; conversationId: string | null }
  | { kind: 'limit'; reply: string }
  | { kind: 'failed'; reply: string; conversationId: string | null }
  /** A person has the chat: the message was stored for them, Nora was not asked. */
  | { kind: 'human'; conversationId: string | null }
  /** Nora is switched off: the server's polite text; signed in, the message was stored. */
  | { kind: 'off'; reply: string; conversationId: string | null }
  | { kind: 'unreachable' };

/** The route's `code`, read in preference to the flags; `null` for a code this app doesn't know. */
function fromCode(b: ChatReply, conversationId: string | null): SendOutcome | null {
  switch (b.code) {
    case 'human_has_chat':
      return { kind: 'human', conversationId };
    case 'rate_limited':
      return b.reply === null ? null : { kind: 'limit', reply: b.reply };
    case 'feature_off':
      return b.reply === null ? null : { kind: 'off', reply: b.reply, conversationId };
    case 'model_timeout':
    case 'model_unavailable':
    case 'bad_request':
    case 'server_error':
      return b.reply === null ? null : { kind: 'failed', reply: b.reply, conversationId };
    case undefined:
    default:
      return null;
  }
}

/**
 * The answer to an outcome: `code` first, the flags when it is absent (an older server) or
 * unknown. Any transport failure (a proxy 429/503, network, our own timeout, a body we can't read)
 * is "couldn't reach Nora", never a refusal; so is an answer with no text to show.
 */
export function sendOutcome(r: Result<ChatReply, ApiError>): SendOutcome {
  if (!r.ok) return { kind: 'unreachable' };
  const b = r.value;
  const conversationId = b.conversationId ?? null;
  const coded = fromCode(b, conversationId);
  if (coded !== null) return coded;
  if (b.reply === null) return { kind: 'unreachable' };
  if (b.limitReached === true) return { kind: 'limit', reply: b.reply };
  if (b.timeout === true || b.error === true)
    return { kind: 'failed', reply: b.reply, conversationId };
  return { kind: 'answered', reply: b.reply, conversationId };
}

/** A conversation the route names replaces ours; none keeps what we had. */
export function nextConversationId(prev: string | null, o: SendOutcome): string | null {
  if (o.kind === 'limit' || o.kind === 'unreachable') return prev;
  return o.conversationId ?? prev;
}
