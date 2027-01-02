import { onlineManager } from '@tanstack/react-query';

/**
 * Settles with `work`, or as soon as the phone has no signal. TanStack holds a read while offline,
 * so a pull to refresh that waits for it would spin until the signal is back; the read itself still
 * runs then. Never rejects: what was on screen stays.
 */
export function untilOffline(work: Promise<unknown>): Promise<void> {
  return new Promise((resolve) => {
    if (!onlineManager.isOnline()) {
      work.catch(() => undefined);
      resolve();
      return;
    }
    const off = onlineManager.subscribe((online) => {
      if (!online) done();
    });
    const done = () => {
      off();
      resolve();
    };
    work.then(done, done);
  });
}

/**
 * A save's `onSettled`. Done: the button stays busy until the lists have read again, so the same
 * step can't be tapped twice. Failed: it says so now, and the lists read on their own.
 */
export function afterSave(error: unknown, lists: Promise<unknown>): Promise<void> | undefined {
  const read = untilOffline(lists);
  return error === null ? read : undefined;
}
