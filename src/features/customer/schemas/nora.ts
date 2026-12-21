import { z } from 'zod';

import { CONVERSATION_STATUSES } from '@/features/customer/domain/nora/status';

/** Conversation ids end up in a Realtime filter string: only a UUID is ever used. */
export const conversationId = z.uuid();

// POST /api/support/chat: always HTTP 200, with flags (web `app/api/support/chat/route.js`).
export const chatReplyBody = z.object({
  reply: z.string(),
  conversationId: conversationId.nullable().optional(),
  limitReached: z.boolean().optional(),
  timeout: z.boolean().optional(),
  error: z.boolean().optional(),
});

// support_conversations / support_messages rows (baseline migration), own rows under RLS.
export const conversationRow = z.object({
  id: conversationId,
  status: z.enum(CONVERSATION_STATUSES),
});
export const messageRow = z.object({
  id: z.string(),
  role: z.enum(['user', 'assistant', 'agent']),
  content: z.string(),
  created_at: z.string(),
});
export type MessageRow = z.infer<typeof messageRow>;
