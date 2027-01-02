import { useCallback, useEffect, useMemo, useState } from 'react';

import { gateDb, hasGateDb } from '@/features/gate/offline/gateDb';
import type { ScannableEvent } from '@/shared/api/scannableEvents';
import { captureException } from '@/shared/monitoring';

const NONE: readonly ScannableEvent[] = [];

type OfflineLists = {
  lists: ReadonlySet<string>;
  /** The same events as rows to open: with no signal they are all that can be shown. */
  events: readonly ScannableEvent[];
  reload: () => void;
};

// Which events have a finished offline list on this phone. Never blocks or fails the event list.
// Re-reads whenever the screen regains focus (a list may have been downloaded on the detail
// screen, or the gate DB may not have existed at mount) and on an explicit reload.
export function useOfflineLists(userId: string | null, focused: boolean): OfflineLists {
  const [events, setEvents] = useState(NONE);
  const [tick, setTick] = useState(0);
  const reload = useCallback(() => {
    setTick((t) => t + 1);
  }, []);
  useEffect(() => {
    if (userId === null || !focused) return;
    const sub = { live: true };
    void (async () => {
      try {
        if (!(await hasGateDb(userId))) return;
        const db = await gateDb(userId);
        const list = await db.roster.readyEvents(Date.now());
        if (!sub.live) return;
        setEvents(
          list.map((e) => ({ id: e.id, title: e.title, startsAt: e.eventDate, location: null })),
        );
      } catch (e) {
        captureException(e);
      }
    })();
    return () => {
      sub.live = false;
    };
  }, [userId, focused, tick]);
  const lists = useMemo(() => new Set(events.map((e) => e.id)), [events]);
  return { lists, events, reload };
}
