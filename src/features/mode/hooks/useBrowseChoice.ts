import { create } from 'zustand';

import { plainKv } from '@/shared/platform/storage';

const KEY = 'bh.browse';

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
    set({ browsing: true });
    void plainKv.set(KEY, '1').catch(() => undefined);
  },
  async clear() {
    set({ clearing: true });
    // Durable first: if the app dies mid-clear, the next start must not find browsing still on.
    try {
      await plainKv.delete(KEY);
    } catch {
      // The delete failed; an explicit "off" value does the same job for load().
      await plainKv.set(KEY, '0').catch(() => undefined);
    }
    set({ browsing: false, clearing: false });
  },
}));
