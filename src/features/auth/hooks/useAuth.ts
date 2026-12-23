import { create } from 'zustand';

import { reduceAuth, type AuthState, type SessionEvent } from '@/features/auth/domain/authState';
import { createRecovery } from '@/features/auth/domain/recovery';
import { mapSignInError, type SignInError } from '@/features/auth/domain/signInErrors';
import { performSignOut, SignOutIncomplete } from '@/features/auth/domain/signOut';
import { planSignOut, type SignOutOptions } from '@/features/auth/domain/signOutPlan';
import { mapVerifyError, type VerifyError } from '@/features/auth/domain/verifyErrors';
import { useAuthNotice } from '@/features/auth/hooks/useAuthNotice';
import { queryClient } from '@/shared/api/queryClient';
import { onceGuard } from '@/shared/lib/once';
import {
  checkSignOut,
  runAfterSignedOut,
  runAlwaysWipes,
  runBeforeSignOut,
  runSignOutUndone,
  wipeOnSignOut,
  type SignOutCheck,
} from '@/shared/lib/signOutGuard';
import { secureKv } from '@/shared/platform/secureStore';
import { sessionStore, STORAGE_KEY, supabase } from '@/shared/supabase/client';

const recoveryMarker = createRecovery(secureKv);

/** Read by the session listener at cold start: a leftover marker means "sign out locally". */
export const recoveryPending = (): Promise<boolean> => recoveryMarker.pending();

/** A marker with no session behind it (cold start, signed out) is stale: drop it, best effort. */
export const clearStaleRecovery = (): Promise<void> =>
  recoveryMarker.finish().catch(() => undefined);

type Store = {
  state: AuthState;
  /** A password reset is in progress: signed in by a code, but no new password saved yet. */
  recovery: boolean;
  dispatch: (e: SessionEvent) => void;
  signIn: (email: string, password: string) => Promise<SignInError | null>;
  /** `incomplete`: the local session couldn't be removed; still signed in (try again). */
  signOut: (opts?: SignOutOptions) => Promise<{ blocked: SignOutCheck | null; incomplete?: true }>;
  verifyCode: (
    email: string,
    code: string,
    type: 'signup' | 'recovery',
  ) => Promise<VerifyError | null>;
  finishRecovery: () => Promise<void>;
  /** After the new password is saved. False: it was saved, but this device is now signed out. */
  completeRecovery: (password: string) => Promise<boolean>;
  abandonRecovery: () => Promise<void>;
  /** `closed`: the account is banned, i.e. a deletion already went through. */
  checkPassword: (password: string) => Promise<'ok' | 'wrong' | 'transient' | 'closed'>;
  /** `userId` is captured before the delete starts: the session may already be gone by now. */
  signOutAfterDeletion: (userId: string) => Promise<void>;
};

// Clears the reset-in-progress state. Best effort and never rejects: the store flag is always
// cleared, and a marker that could not be deleted only causes a local sign-out at the next start.
async function clearRecovery(set: (p: { recovery: boolean }) => void): Promise<void> {
  try {
    await recoveryMarker.finish();
  } catch {
    // see above
  } finally {
    set({ recovery: false });
  }
}

// Drops this device's session only (no server-side revocation of other sessions).
// `revoked`: the server has already ended it, so there is nothing to call (and no wait for it).
async function signOutLocally(revoked = false): Promise<void> {
  await performSignOut({
    remote: () =>
      revoked ? Promise.resolve({ error: 'revoked' }) : supabase.auth.signOut({ scope: 'local' }),
    removeLocal: () => sessionStore.removeItem(STORAGE_KEY),
    onSignedOut: () => {
      queryClient.clear();
      useAuth.getState().dispatch({ type: 'SIGNED_OUT' });
    },
  });
}

// A sign-out whose always-wipes were cut short (app killed mid-wipe) is finished at the next
// start: no session at cold start runs them once more. They are idempotent.
const startupWipe = onceGuard();

export const useAuth = create<Store>((set, get) => ({
  state: { status: 'loading' },
  recovery: false,
  dispatch: (e) => {
    set({ state: reduceAuth(get().state, e) });
    // The one place every sign-out passes through (ours, an abandoned reset, a deletion, or the
    // server ending the session). A blocked or cancelled sign-out never dispatches SIGNED_OUT.
    if (e.type === 'SIGNED_OUT') {
      void runAlwaysWipes();
      void runAfterSignedOut();
    } else if (e.type === 'INITIAL_SESSION' && e.session === null) {
      startupWipe(() => {
        void runAlwaysWipes();
      });
    }
  },
  async signIn(email, password) {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    return error ? mapSignInError(error) : null;
  },
  async signOut(opts = {}) {
    const s = get().state;
    const userId = s.status === 'signedIn' ? s.userId : null;
    if (userId !== null && opts.keepOfflineData !== true) {
      let check: SignOutCheck | null = null;
      try {
        check = await checkSignOut(userId);
      } catch {
        check = null;
      }
      const plan = planSignOut(check, opts);
      if (typeof plan === 'object') return { blocked: plan.blocked };
      if (plan === 'wipe') await wipeOnSignOut(userId);
    }
    // While the session still works (e.g. removing this phone's push token); bounded, never fails.
    if (userId !== null) await runBeforeSignOut();
    try {
      await performSignOut({
        remote: () => supabase.auth.signOut(),
        removeLocal: () => sessionStore.removeItem(STORAGE_KEY),
        onSignedOut: () => {
          queryClient.clear();
          get().dispatch({ type: 'SIGNED_OUT' });
        },
      });
    } catch (e) {
      if (e instanceof SignOutIncomplete) {
        void runSignOutUndone();
        return { blocked: null, incomplete: true };
      }
      throw e;
    }
    return { blocked: null };
  },
  async verifyCode(email, code, type) {
    if (type !== 'recovery') {
      const { error } = await supabase.auth.verifyOtp({ email, token: code, type });
      return error ? mapVerifyError(error) : null;
    }
    // Before verifyOtp: its PASSWORD_RECOVERY event must already see the reset in progress. Any
    // failure (thrown or returned) must undo that, or the app would stay pinned to the auth screens.
    set({ recovery: true });
    try {
      await recoveryMarker.begin();
      const { error } = await supabase.auth.verifyOtp({ email, token: code, type });
      if (!error) return null;
      await clearRecovery(set);
      return mapVerifyError(error);
    } catch {
      await clearRecovery(set);
      return 'transient';
    }
  },
  async finishRecovery() {
    await clearRecovery(set);
  },
  async completeRecovery(password) {
    // Saving a password ends every session of the account on the server, the reset's own included
    // (2026-12-23 logs: `session_not_found` seconds later). Its access token still reads data until
    // it expires, so the app looked signed in while refreshes and checked routes failed. Sign in
    // again with the new password, before `recovery` clears and the app starts using the session.
    const s = get().state;
    let signedIn = false;
    if (s.status === 'signedIn') {
      try {
        const { error } = await supabase.auth.signInWithPassword({ email: s.email, password });
        signedIn = !error;
      } catch {
        // The password is saved either way: fall through to a clean sign-in.
      }
    }
    if (signedIn) {
      await get().finishRecovery();
      return true;
    }
    // As abandonRecovery, without its server call: signed out first, then the reset ends.
    try {
      await signOutLocally(true);
    } catch {
      queryClient.clear();
      get().dispatch({ type: 'SIGNED_OUT' });
    }
    await clearRecovery(set);
    useAuthNotice.getState().set('passwordSaved');
    return false;
  },
  async abandonRecovery() {
    // Leaving the new-password screen (or a cold start mid-reset): the code alone must never
    // leave the user signed in. Local only: the user's other sessions stay; offline gate data
    // is kept (FR-3.11). Never rejects: whatever fails, the app ends up signed out.
    // Order matters: the flag (and marker) stay set until this device is signed out, so the
    // root layout never sees "signed in, no reset" and starts a mode lookup with a reset session.
    try {
      await signOutLocally();
    } catch {
      queryClient.clear();
      get().dispatch({ type: 'SIGNED_OUT' });
    }
    await clearRecovery(set);
  },
  async checkPassword(password) {
    const s = get().state;
    if (s.status !== 'signedIn') return 'wrong';
    const { error } = await supabase.auth.signInWithPassword({ email: s.email, password });
    if (!error) return 'ok';
    const kind = mapSignInError(error);
    if (kind === 'invalidCredentials') return 'wrong';
    if (kind === 'accountClosed') return 'closed';
    return 'transient';
  },
  async signOutAfterDeletion(userId) {
    // Wipe by the captured id, whatever the store says: a banned refresh can have emitted
    // SIGNED_OUT already, and the encrypted roster/outbox must not outlive a deleted account.
    try {
      await wipeOnSignOut(userId);
    } catch {
      // The account is gone server-side; local data is wiped best effort and sign-out still runs.
    }
    // Never rejects: the account no longer exists, so whatever fails the app ends up signed out.
    try {
      await signOutLocally();
    } catch {
      queryClient.clear();
      get().dispatch({ type: 'SIGNED_OUT' });
    }
    useAuthNotice.getState().set('accountDeleted');
  },
}));
