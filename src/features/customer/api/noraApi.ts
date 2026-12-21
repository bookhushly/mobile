import type { ChatReply, WindowTurn } from '@/features/customer/domain/nora';
import { chatReplyBody } from '@/features/customer/schemas/nora';
import type { ApiClient } from '@/shared/api/client';
import type { ApiError } from '@/shared/lib/errors';
import type { Result } from '@/shared/lib/result';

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
