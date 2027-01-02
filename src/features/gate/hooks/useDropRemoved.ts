import { useEffect } from 'react';

import { dropRemoved } from '@/features/gate/offline/dropRemoved';
import type { ScannableEvent } from '@/shared/api/scannableEvents';
import { captureException } from '@/shared/monitoring';
import { scannerDb } from '@/shared/supabase/scannerDb';

/** Once the server's list is in, saved lists for events no longer on it are checked and dropped. */
export function useDropRemoved(
  userId: string | null,
  live: readonly ScannableEvent[] | null,
  saved: readonly ScannableEvent[],
  onDropped: () => void,
): void {
  useEffect(() => {
    if (userId === null || live === null) return;
    const ids = new Set(live.map((e) => e.id));
    if (saved.every((e) => ids.has(e.id))) return;
    dropRemoved(userId, ids, scannerDb)
      .then((n) => {
        if (n > 0) onDropped();
      })
      .catch(captureException);
  }, [userId, live, saved, onDropped]);
}
