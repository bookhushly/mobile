import type { ChatReply, WindowTurn } from '@/features/customer/domain/nora';
import {
  chatReplyBody,
  conversationId as uuid,
  handoffBody,
  personMessageBody,
} from '@/features/customer/schemas/nora';
import type { ApiClient } from '@/shared/api/client';
import type { ApiError } from '@/shared/lib/errors';
import { err, type Result } from '@/shared/lib/result';

/** Above the route's own 20 s model timeout, so its `timeout` answer arrives before ours. */
export const NORA_TIMEOUT_MS = 25_000;

type Requester = Pick<ApiClient, 'request'>;

export type NoraSend = {
  messages: WindowTurn[];
  conversationId: string | null;
  sessionId: string;
};

/**
 * One message to Nora (Bearer). Never retried by the client: the route stores the user message
 * before answering and has no idempotency, so a retry would store it twice. Never sends `userId`
 * (the route would trust it).
 */
export function sendToNora(c: Requester, body: NoraSend): Promise<Result<ChatReply, ApiError>> {
  return c.request('/api/support/chat', {
    method: 'POST',
    body,
    schema: chatReplyBody,
    timeoutMs: NORA_TIMEOUT_MS,
    maxRetries: 0,
  });
}

/** The id goes into a path: anything but a UUID is never sent. */
const conversationPath = (id: string, tail: 'handoff' | 'messages') =>
  uuid.safeParse(id).success ? `/api/support/conversations/${id}/${tail}` : null;

/**
 * Ask for a person (web PR 287, §3). Idempotent on the server (already handed off answers 200 with
 * the current status), so the client's bounded retries are safe.
 */
export function handOffRoute(
  c: Requester,
  conversationId: string,
): Promise<Result<{ status: string }, ApiError>> {
  const path = conversationPath(conversationId, 'handoff');
  if (path === null) return Promise.resolve(err({ kind: 'validation' }));
  return c.request(path, { method: 'POST', schema: handoffBody, idempotent: true });
}

/**
 * A message to the person who has the chat (§4). `client_id` is minted once per message and sent
 * again on every retry, so a retry answers the stored row instead of storing a duplicate.
 */
export function sendToPerson(
  c: Requester,
  conversationId: string,
  body: { content: string; client_id: string },
): Promise<Result<{ id: string }, ApiError>> {
  const path = conversationPath(conversationId, 'messages');
  if (path === null) return Promise.resolve(err({ kind: 'validation' }));
  return c.request(path, { method: 'POST', body, schema: personMessageBody, idempotent: true });
}
