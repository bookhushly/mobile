import { z } from 'zod';

import type { ConversationStatus, ServerMessage } from '@/features/customer/domain/nora';
import {
  conversationId as uuid,
  conversationRow,
  messageRow,
} from '@/features/customer/schemas/nora';
import { supabase } from '@/shared/supabase/client';

export type NoraLiveHandlers = {
  /** A new assistant or agent message (the user's own rows are left to the refetch). */
  onMessage: (m: ServerMessage) => void;
  /** `assignedName`: the agent's first name, `undefined` when the payload has no such column. */
  onStatus: (s: ConversationStatus, assignedName?: string | null) => void;
  /** `true` once joined (again): refetch to catch up; `false` while the channel is down. */
  onConnected: (up: boolean) => void;
};

const statusOnly = conversationRow.pick({ status: true, assigned_name: true });
const payloadNew = z.object({ new: z.unknown() });

/**
 * Realtime for one conversation (supabase-js 2.117 channel API): INSERTs on support_messages and
 * UPDATEs on support_conversations, filtered to it. RLS decides what is delivered (own rows;
 * migration 20261126150000 publishes both tables). Returns the unsubscribe.
 */
export function subscribeNora(conversationId: string, h: NoraLiveHandlers): () => void {
  // The id goes into a filter string: anything but a UUID is never subscribed to.
  if (!uuid.safeParse(conversationId).success) return () => undefined;
  const life = { gone: false };
  let channel: ReturnType<typeof supabase.channel> | null = null;
  const topic = `nora:${conversationId}`;

  void (async () => {
    // A same-topic channel still leaving (a quick remount) would be torn down under us.
    const leaving = supabase.getChannels().filter((c) => c.topic === `realtime:${topic}`);
    await Promise.all(leaving.map((c) => supabase.removeChannel(c))).catch(() => undefined);
    // postgres_changes is filtered by RLS with the user's token, not the anon key.
    await supabase.realtime.setAuth().catch(() => undefined);
    if (life.gone) return;
    channel = supabase
      .channel(topic)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'support_messages',
          filter: `conversation_id=eq.${conversationId}`,
        },
        (payload) => {
          const p = payloadNew.safeParse(payload);
          const row = messageRow.safeParse(p.success ? p.data.new : null);
          if (!row.success || row.data.role === 'user') return;
          h.onMessage({
            id: row.data.id,
            role: row.data.role,
            content: row.data.content,
            createdAt: row.data.created_at,
          });
        },
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'support_conversations',
          filter: `id=eq.${conversationId}`,
        },
        (payload) => {
          const p = payloadNew.safeParse(payload);
          const row = statusOnly.safeParse(p.success ? p.data.new : null);
          if (!row.success) return;
          if (row.data.assigned_name === undefined) h.onStatus(row.data.status);
          else h.onStatus(row.data.status, row.data.assigned_name);
        },
      );
    channel.subscribe((status) => {
      if (life.gone) return;
      // Widened: the enum member is not comparable to its literal.
      const s: string = status;
      if (s === 'SUBSCRIBED') h.onConnected(true);
      else if (s === 'CHANNEL_ERROR' || s === 'TIMED_OUT' || s === 'CLOSED') h.onConnected(false);
    });
  })();

  return () => {
    life.gone = true;
    if (channel !== null) void supabase.removeChannel(channel);
  };
}
