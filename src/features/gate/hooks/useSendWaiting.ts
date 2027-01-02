import { onlineManager } from '@tanstack/react-query';
import { useEffect } from 'react';

import { sendWaiting } from '@/features/gate/offline/sendWaiting';
import { captureException } from '@/shared/monitoring';

/**
 * On the Events list: admissions from an event nobody has reopened since are sent too, when it
 * comes into view and when the connection returns. The open event's scanner sends its own.
 */
export function useSendWaiting(userId: string | null, focused: boolean): void {
  useEffect(() => {
    if (userId === null || !focused) return;
    let busy = false;
    const send = () => {
      if (busy || !onlineManager.isOnline()) return;
      busy = true;
      sendWaiting(userId, false)
        .catch(captureException)
        .finally(() => {
          busy = false;
        });
    };
    send();
    return onlineManager.subscribe(send);
  }, [userId, focused]);
}
