import { onlineManager } from '@tanstack/react-query';
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { sendWaiting } from '@/features/gate/offline/sendWaiting';
import { captureException } from '@/shared/monitoring';

/** Long enough for a failed send's wait to have passed on most tries. */
export const RESEND_MS = 30_000;

/**
 * On the Events list: admissions from an event nobody has reopened since are sent too, when it
 * comes into view, when the connection or the app comes back, and every so often while it's open.
 * The open event's scanner sends its own.
 */
export function useSendWaiting(userId: string | null, focused: boolean): void {
  useEffect(() => {
    if (userId === null || !focused) return;
    const sub = { live: true };
    let busy = false;
    const send = () => {
      if (busy || !onlineManager.isOnline()) return;
      busy = true;
      sendWaiting(userId, false, () => sub.live)
        .catch(captureException)
        .finally(() => {
          busy = false;
        });
    };
    send();
    const offOnline = onlineManager.subscribe(send);
    const app = AppState.addEventListener('change', (s) => {
      if (s === 'active') send();
    });
    const timer = setInterval(send, RESEND_MS);
    return () => {
      sub.live = false;
      offOnline();
      app.remove();
      clearInterval(timer);
    };
  }, [userId, focused]);
}
