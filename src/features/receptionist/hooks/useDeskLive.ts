import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { deskKeys } from '@/features/receptionist/hooks/deskKeys';
import { throttle } from '@/shared/lib/throttle';
import { supabase } from '@/shared/supabase/client';

// A busy hotel streams events: refetch at once on the first, then at most once per gap (one
// trailing run picks up the rest). A check-in sends two, a reassign up to three.
const LIVE_GAP_MS = 5_000;

/** The web's private front-desk topic (web `lib/hotel/realtime.js`, migration 20261117120000). */
export const deskTopic = (hotelId: string) => `hotel:${hotelId}`;

/**
 * R10: Realtime is only a "refetch now" trigger. The server broadcasts a content-free `changed`
 * (`{table}` only) on the private channel `hotel:<id>` whenever that hotel's bookings or rooms
 * change; its `realtime.messages` policy lets in admins, the owning vendor and assigned staff
 * (BACKEND_STATUS §4). Production no longer publishes the hotel tables, so `postgres_changes`
 * would hear nothing. Missed events (backgrounded, dropped socket) are covered by polling and the
 * foreground refetch, and a SUBSCRIBED (re)join refetches so the desk catches up. Mounted once per
 * hotel in the (receptionist) layout.
 */
export function useDeskLive(hotelId: string): void {
  const queryClient = useQueryClient();
  useEffect(() => {
    // An object, not a let: the join is async, and an unmount during it must stop it.
    const life = { gone: false };
    const bump = throttle(() => {
      // Backgrounded: the foreground refetch catches up, so don't spend a refetch now.
      if (AppState.currentState !== 'active') return;
      // A refetch already in flight (poll, action) is kept rather than cancelled and restarted.
      void queryClient.invalidateQueries(
        { queryKey: deskKeys.all(hotelId) },
        { cancelRefetch: false },
      );
    }, LIVE_GAP_MS);
    const topic = deskTopic(hotelId);
    let channel: ReturnType<typeof supabase.channel> | null = null;

    void (async () => {
      // `channel(topic)` hands back a same-topic channel that is still leaving (a quick remount);
      // it would be torn down under us, so it goes first.
      const leaving = supabase.getChannels().filter((c) => c.topic === `realtime:${topic}`);
      await Promise.all(leaving.map((c) => supabase.removeChannel(c))).catch(() => undefined);
      // A private channel is authorised by the user's token, not the anon key.
      await supabase.realtime.setAuth().catch(() => undefined);
      if (life.gone) return;
      channel = supabase
        .channel(topic, { config: { private: true } })
        .on('broadcast', { event: 'changed' }, () => {
          bump.call();
        });
      channel.subscribe((status) => {
        // Widened: the enum member is not comparable to its literal.
        const s: string = status;
        if (s === 'SUBSCRIBED') bump.call();
      });
    })();

    return () => {
      life.gone = true;
      bump.cancel();
      if (channel !== null) void supabase.removeChannel(channel);
    };
  }, [hotelId, queryClient]);
}
