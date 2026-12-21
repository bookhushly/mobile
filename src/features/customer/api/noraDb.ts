import { z } from 'zod';

import { read, type DbRow } from '@/features/customer/api/customerDb';
import {
  NORA_MAX_CHARS,
  type ConversationStatus,
  type ServerMessage,
} from '@/features/customer/domain/nora';
import { conversationRow, messageRow } from '@/features/customer/schemas/nora';
import type { ApiError } from '@/shared/lib/errors';
import { err, ok, type Result } from '@/shared/lib/result';
import { supabase } from '@/shared/supabase/client';

// support_conversations / support_messages under the customer's own-row RLS (BACKEND_STATUS §7).
// Reads only, once web PR 287 is deployed: the handoff and the messages to a person go through its
// routes (`noraApi`). The two direct writes below are the fallback for a web without those routes
// (a route-not-found 404); they can go once PR 287 is live everywhere and migration 20261221150000
// (customers lose INSERT/UPDATE on both tables) is applied.

// `*`, not a column list: `assigned_name` and `client_id` (migration 20261221140000) may not exist
// yet, and naming a missing column fails the whole read. Both tables are the user's own rows.

/** The newest messages of a conversation that are read; older ones are not shown. */
const MESSAGES_LIMIT = 200;

export type NoraQuery = PromiseLike<DbRow> & {
  eq(column: string, value: string): NoraQuery;
  neq(column: string, value: string): NoraQuery;
  order(column: string, opts: { ascending: boolean }): NoraQuery;
  limit(count: number): NoraQuery;
  maybeSingle(): PromiseLike<DbRow>;
};
type Returning = { select(columns: 'id'): PromiseLike<DbRow> };
type Filtered = { eq(column: string, value: string): Filtered } & Returning;
export type NoraClient = {
  from(table: 'support_conversations' | 'support_messages'): {
    select(columns: string): NoraQuery;
    insert(values: Record<string, unknown>): Returning;
    update(values: Record<string, unknown>): Filtered;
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
const ids = z.array(z.object({ id: z.string() }));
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

/** RLS answers a write it refuses (or a stale session) with "0 rows". */
const nothingChanged = (): Result<never, ApiError> => err({ kind: 'forbidden' });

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
          client.from('support_conversations').select(CONVERSATION_COLUMNS).eq('id', conversationId).maybeSingle(),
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

    /** Fallback only (see the top): the own row to `pending_human`, checked to have changed. */
    async handOff(conversationId: string): Promise<Result<void, ApiError>> {
      const r = await read(
        client
          .from('support_conversations')
          .update({ status: 'pending_human' })
          .eq('id', conversationId)
          .select('id'),
        ids,
      );
      if (!r.ok) return r;
      return r.value.length === 0 ? nothingChanged() : ok(undefined);
    },

    /**
     * Fallback only (see the top): a message to a person, only ever `role: 'user'`. No `client_id`:
     * that column may not exist on a database this fallback still serves.
     */
    async insertUserMessage(
      conversationId: string,
      text: string,
    ): Promise<Result<string, ApiError>> {
      const r = await read(
        client
          .from('support_messages')
          .insert({
            conversation_id: conversationId,
            role: 'user',
            content: text.trim().slice(0, NORA_MAX_CHARS),
            status: 'sent',
          })
          .select('id'),
        ids,
      );
      if (!r.ok) return r;
      const id = r.value[0]?.id;
      return id === undefined ? nothingChanged() : ok(id);
    },
  };
}
export type NoraDb = ReturnType<typeof createNoraDb>;

const live: NoraClient = {
  from: (table) => ({
    select: (columns) => supabase.from(table).select<string, unknown>(columns),
    insert: (values) => ({ select: (c) => supabase.from(table).insert(values).select(c) }),
    update: (values) => {
      const wrapUpdate = (b: ReturnType<ReturnType<typeof supabase.from>['update']>): Filtered => ({
        eq: (column, value) => wrapUpdate(b.eq(column, value)),
        select: (c) => b.select(c),
      });
      return wrapUpdate(supabase.from(table).update(values));
    },
  }),
};
export const noraDb = createNoraDb(live);
