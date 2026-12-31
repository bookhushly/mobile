import { create } from 'zustand';

import { plainKv } from '@/shared/platform/storage';

const KEY = 'bh.balanceHidden';

type Store = {
  /** Null until this phone's choice is read: an amount waits for it, so it never flashes. */
  hidden: boolean | null;
  load: () => Promise<void>;
  toggle: () => void;
};

/** Whether they asked for the balance to be hidden, remembered on this phone. */
export const useBalanceHidden = create<Store>((set, get) => ({
  hidden: null,
  async load() {
    if (get().hidden !== null) return;
    const saved = await plainKv.get(KEY).catch(() => null);
    set((s) => (s.hidden === null ? { hidden: saved === '1' } : s));
  },
  toggle() {
    const hidden = get().hidden !== true;
    set({ hidden });
    void plainKv.set(KEY, hidden ? '1' : '0').catch(() => undefined);
  },
}));
