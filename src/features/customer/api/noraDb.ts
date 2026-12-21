import { z } from 'zod';

import { read, type DbRow } from '@/features/customer/api/customerDb';
import type { ConversationStatus, ServerMessage } from '@/features/customer/domain/nora';
import { conversationRow, messageRow } from '@/features/customer/schemas/nora';
import type { ApiError } from '@/shared/lib/errors';
import { ok, type Result } from '@/shared/lib/result';
import { supabase } from '@/shared/supabase/client';

// support_conversations / support_messages under the customer's own-row RLS (BACKEND_STATUS §7).
// Reads only: the handoff and the messages to a person go through the web's routes (`noraApi`).

/** The newest messages of a conversation that are read; older ones are not shown. */
const MESSAGES_LIMIT = 200;

export type NoraQuery = PromiseLike<DbRow> & {
  eq(column: string, value: string): NoraQuery;
  neq(column: string, value: string): NoraQuery;
  order(column: string, opts: { ascending: boolean }): NoraQuery;
  limit(count: number): NoraQuery;
  maybeSingle(): PromiseLike<DbRow>;
};
export type NoraClient = {
  from(table: 'support_conversations' | 'support_messages'): {
    select(columns: string): NoraQuery;
  };
};

export type Thread = {
  conversationId: string | null;
  status: ConversationStatus | null;
  rows: ServerMessage[];
  /** The helping agent's first name; `undefined` before migration 20261221140000. */
  assignedName?: string | null;
};

const conversations = z.array(conversationRow);
const maybeConversation = conversationRow.nullable();
// A row the app can't read (a role added later) is left out, never fatal.
const messages = z.array(z.unknown()).transform((rows) =>
  rows
    .flatMap((x) => {
      const p = messageRow.safeParse(x);
      return p.success
        ? [
            {
              id: p.data.id,
              role: p.data.role,
              content: p.data.content,
              createdAt: p.data.created_at,
              ...(p.data.client_id == null ? {} : { clientId: p.data.client_id }),
            },
          ]
        : [];
    })
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
);

// Only what the app reads. `assigned_name` and `client_id` need migration 20261221140000, applied on
// production 2026-12-21 (owner's check: both columns, the trigger and the index present).
const CONVERSATION_COLUMNS = 'id, status, assigned_name';
const MESSAGE_COLUMNS = 'id, role, content, created_at, client_id';

export function createNoraDb(client: NoraClient) {
  return {
    /**
     * The conversation on screen re-read by id (it may have been resolved); with none, the newest
     * one of this user's that isn't resolved. Then its messages, oldest first.
     */
    async thread(userId: string, conversationId: string | null): Promise<Result<Thread, ApiError>> {
      let conv: z.infer<typeof conversationRow> | null;
      if (conversationId === null) {
        const r = await read(
          client
            .from('support_conversations')
            .select(CONVERSATION_COLUMNS)
            .eq('user_id', userId)
            .neq('status', 'resolved')
            .order('created_at', { ascending: false })
            .limit(1),
          conversations,
        );
        if (!r.ok) return r;
        conv = r.value[0] ?? null;
      } else {
        const r = await read(
          client
            .from('support_conversations')
            .select(CONVERSATION_COLUMNS)
            .eq('id', conversationId)
            // RLS already limits it to own rows; named too, so another's id never reads.
            .eq('user_id', userId)
            .maybeSingle(),
          maybeConversation,
        );
        if (!r.ok) return r;
        conv = r.value;
      }
      if (conv === null) return ok({ conversationId: null, status: null, rows: [] });
      const m = await read(
        client
          .from('support_messages')
          .select(MESSAGE_COLUMNS)
          .eq('conversation_id', conv.id)
          .order('created_at', { ascending: false })
          .limit(MESSAGES_LIMIT),
        messages,
      );
      if (!m.ok) return m;
      return ok({
        conversationId: conv.id,
        status: conv.status,
        rows: m.value,
        ...(conv.assigned_name === undefined ? {} : { assignedName: conv.assigned_name }),
      });
    },
  };
}
export type NoraDb = ReturnType<typeof createNoraDb>;

const live: NoraClient = {
  from: (table) => ({
    select: (columns) => supabase.from(table).select<string, unknown>(columns),
  }),
};
export const noraDb = createNoraDb(live);
