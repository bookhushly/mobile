import { onlineManager } from '@tanstack/react-query';
import { useSyncExternalStore } from 'react';

const subscribe = (changed: () => void) => onlineManager.subscribe(changed);

/** Whether the phone itself has no connection; a slow or failing server doesn't count. */
export function useOffline(): boolean {
  return !useSyncExternalStore(subscribe, () => onlineManager.isOnline());
}
