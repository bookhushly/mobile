import { create } from 'zustand';

export type AuthNotice = 'accountDeleted' | 'passwordSaved' | null;

type Store = { notice: AuthNotice; set: (n: AuthNotice) => void; clear: () => void };

// One-shot message for the entry screen: the account was deleted, or a new password was saved but
// signing in with it didn't go through.
export const useAuthNotice = create<Store>((set) => ({
  notice: null,
  set: (notice) => {
    set({ notice });
  },
  clear: () => {
    set({ notice: null });
  },
}));
