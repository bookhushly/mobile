import * as Notifications from 'expo-notifications';
import { useEffect, useRef } from 'react';

import { pushRegistration, setPushSignedIn } from '@/shared/push/pushDevice';
import { pushTarget, type PushTarget } from '@/shared/push/pushTarget';

type Props = {
  /** Signed in for real (not mid password reset). */
  signedIn: boolean;
  /** The app's resolved mode (`useRouteStore`); a tap waits until it is customer or vendor. */
  mode: string;
  onOpen: (target: NonNullable<PushTarget>) => void;
};

/**
 * Registers this phone's push token while signed in (again whenever the token changes), and opens
 * what a tapped push is about once the app knows its mode (a cold start waits for it).
 */
export function usePush({ signedIn, mode, onOpen }: Props): void {
  useEffect(() => {
    setPushSignedIn(signedIn);
    if (!signedIn) return;
    void pushRegistration.register();
    // Only a token that changed registers again: fetching the token (inside register) fires this
    // listener with the same token, which looped and spent the rate limit (2026-12-08).
    let seen: string | null = null;
    const sub = Notifications.addPushTokenListener((t) => {
      const value = typeof t.data === 'string' ? t.data : JSON.stringify(t.data);
      if (value === seen) return;
      seen = value;
      void pushRegistration.register();
    });
    return () => {
      sub.remove();
    };
  }, [signedIn]);

  const response = Notifications.useLastNotificationResponse();
  const handled = useRef<string | null>(null);
  useEffect(() => {
    if (response === undefined || response === null) return;
    // Wait for the mode; a tap that lands in a staff mode opens nothing, now or later.
    if (mode === 'loading') return;
    const id = response.notification.request.identifier;
    if (handled.current === id) return;
    handled.current = id;
    Notifications.clearLastNotificationResponse();
    if (response.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
    const target = pushTarget(response.notification.request.content.data, mode);
    if (target === null) return;
    // A tick later: on a cold start the mode's home redirect lands first, then this opens on top.
    const t = setTimeout(() => {
      onOpen(target);
    }, 0);
    return () => {
      clearTimeout(t);
    };
  }, [response, mode, onOpen]);
}
