import { useCallback, useEffect, useRef } from 'react';
import { Platform } from 'react-native';

// iOS: Modal `onDismiss` has been missed under the New Architecture; go anyway after this.
const FALLBACK_MS = 600;

/** Leaves the page once its sheet has slid away: iOS can drop a navigation made while one is up. */
export function useAfterSheet() {
  const next = useRef<(() => void) | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const run = useCallback(() => {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
    const go = next.current;
    next.current = null;
    go?.();
  }, []);
  useEffect(
    () => () => {
      if (timer.current !== null) clearTimeout(timer.current);
      next.current = null;
    },
    [],
  );
  return {
    /** Call with the sheet already closing. */
    after: (go: () => void) => {
      next.current = go;
      if (Platform.OS === 'ios') timer.current = setTimeout(run, FALLBACK_MS);
      else run();
    },
    onDismissed: run,
  };
}
