import { router } from 'expo-router';
import { useEffect, useRef } from 'react';
import { BackHandler } from 'react-native';

import { resetPassword } from '@/features/auth/api/accountApi';
import { useAuth } from '@/features/auth/hooks/useAuth';
import { useAuthNotice } from '@/features/auth/hooks/useAuthNotice';
import { NewPasswordScreen } from '@/features/auth/screens/NewPasswordScreen';
import { api } from '@/shared/api/instance';

export default function NewPasswordRoute() {
  const completeRecovery = useAuth((s) => s.completeRecovery);
  const abandonRecovery = useAuth((s) => s.abandonRecovery);
  // Set as soon as the server has the new password, before the sign-in with it: the
  // unmount cleanup and the hardware back button must never sign the user out after a save.
  const saved = useRef(false);
  // Leaving can't undo a save already sent, so Cancel (hidden) and back wait for its answer.
  const saving = useRef(false);
  // Leaving twice (Cancel then back) must not sign out twice or replace the route twice.
  const leaving = useRef(false);

  // Cancel, Start again or Android back: the reset is abandoned (spec decision 4). The store
  // keeps `recovery` until this device is signed out, so the auth group stays in front
  // throughout; this screen then leaves for Welcome itself.
  const leave = () => {
    if (saving.current || saved.current || leaving.current) return;
    leaving.current = true;
    void abandonRecovery().then(() => {
      router.replace('/welcome');
    });
  };

  useEffect(() => {
    // Android hardware back: never just pops.
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      leave();
      return true;
    });
    return () => {
      sub.remove();
    };
  });

  const gone = useRef(false);
  useEffect(() => {
    gone.current = false;
    return () => {
      gone.current = true;
      // Unmounted some other way (e.g. the navigator reset) while the reset is still in progress.
      if (!saved.current && !leaving.current && useAuth.getState().recovery) {
        void useAuth.getState().abandonRecovery();
      }
    };
  }, []);

  return (
    <NewPasswordScreen
      onSave={async (password) => {
        saving.current = true;
        const r = await resetPassword(api, password).finally(() => {
          saving.current = false;
        });
        if (!r.ok) return r;
        if (gone.current) {
          // Taken off this screen while it was saving: never sign in after that (the session on this phone may
          // even be someone else's by now). Only say that the password did change.
          const now = useAuth.getState();
          if (now.recovery || now.state.status === 'signedOut') {
            useAuthNotice.getState().set('passwordSaved');
          }
          return r;
        }
        saved.current = true;
        // Clearing `recovery` lets the root layout resolve the mode and leave the auth screens.
        if (!(await completeRecovery(password))) router.replace('/welcome');
        return r;
      }}
      onLeave={leave}
    />
  );
}
