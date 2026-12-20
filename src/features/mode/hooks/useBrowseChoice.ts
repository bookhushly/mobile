import { create } from 'zustand';

import { plainKv } from '@/shared/platform/storage';

const KEY = 'bh.browse';

// Bumped by every choose, so a clear that was already in flight can tell it has been overtaken.
let generation = 0;

type Store = {
  /** `null` until the stored choice has been read. */
  browsing: boolean | null;
  /** A clear is under way: routing already treats browsing as over, while the stored key goes. */
  clearing: boolean;
  load: () => Promise<void>;
  choose: () => void;
  /** Resolves once the stored choice is gone and browsing is off. */
  clear: () => Promise<void>;
};

// Whether a signed-out person chose to browse. No personal data, and in no always-wipe: it has to
// survive a signed-out cold start, or reopening the app would show Welcome again.
export const useBrowseChoice = create<Store>((set, get) => ({
  browsing: null,
  clearing: false,
  async load() {
    let stored = false;
    try {
      stored = (await plainKv.get(KEY)) === '1';
    } catch {
      stored = false;
    }
    // A choose or clear made during the read is newer than what the read found.
    if (get().browsing === null) set({ browsing: stored });
  },
  choose() {
    generation += 1;
    set({ browsing: true, clearing: false });
    void plainKv.set(KEY, '1').catch(() => undefined);
  },
  async clear() {
    const mine = generation;
    set({ clearing: true });
    // Durable first: if the app dies mid-clear, the next start must not find browsing still on.
    try {
      await plainKv.delete(KEY);
    } catch {
      // The delete failed; an explicit "off" value does the same job for load().
      await plainKv.set(KEY, '0').catch(() => undefined);
    }
    if (generation !== mine) {
      // Browse was chosen again mid-clear: that choice wins, on disk as well as in memory (the
      // delete may have landed after choose's write).
      await plainKv.set(KEY, '1').catch(() => undefined);
      return;
    }
    set({ browsing: false, clearing: false });
  },
}));
