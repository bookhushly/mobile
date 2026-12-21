import { z } from 'zod';

import { CONVERSATION_STATUSES } from '@/features/customer/domain/nora/status';

/** Conversation ids end up in a Realtime filter string: only a UUID is ever used. */
export const conversationId = z.uuid();

// POST /api/support/chat: always HTTP 200, with flags, and a `code` from web PR 287
// (`docs/mobile/SUPPORT_CHAT_API.md` §2); `reply` is null with `human_has_chat`.
export const chatReplyBody = z.object({
  reply: z.string().nullable(),
  code: z.string().optional(),
  conversationId: conversationId.nullable().optional(),
  limitReached: z.boolean().optional(),
  timeout: z.boolean().optional(),
  error: z.boolean().optional(),
});

// POST /api/support/conversations/{id}/handoff → `{ status }` (§3).
export const handoffBody = z.object({ status: z.string() });
// POST /api/support/conversations/{id}/messages → the stored row (§4); only its id is used.
export const personMessageBody = z.object({ id: z.string() });

/** The server caps it at 40 (a first name); capped here too, so a bad row can't flood the line. */
export const AGENT_NAME_MAX = 40;
const agentName = z
  .string()
  .nullable()
  .optional()
  .transform((v) => {
    if (v === undefined || v === null) return v;
    const name = v.trim().slice(0, AGENT_NAME_MAX);
    return name === '' ? null : name;
  });

// support_conversations / support_messages rows (baseline migration), own rows under RLS.
// `assigned_name` and `client_id` come with migration 20261221140000 (on production since 2026-12-21).
export const conversationRow = z.object({
  id: conversationId,
  status: z.enum(CONVERSATION_STATUSES),
  assigned_name: agentName,
});
export const messageRow = z.object({
  id: z.string(),
  role: z.enum(['user', 'assistant', 'agent']),
  content: z.string(),
  created_at: z.string(),
  client_id: z.string().nullable().optional(),
});
export type MessageRow = z.infer<typeof messageRow>;
