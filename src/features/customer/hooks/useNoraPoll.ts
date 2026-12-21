import { useEffect } from 'react';
import { AppState } from 'react-native';

/** While someone from support has the chat: a safety net against a socket that dropped quietly. */
export const NORA_POLL_MS = 30_000;

/** Calls `refetch` every 30 s while `on` and the app is in the foreground. */
export function useNoraPoll(on: boolean, refetch: () => Promise<unknown>): void {
  useEffect(() => {
    if (!on) return;
    let timer: ReturnType<typeof setInterval> | null = null;
    const start = () => {
      timer ??= setInterval(() => {
        void refetch();
      }, NORA_POLL_MS);
    };
    const stop = () => {
      if (timer !== null) clearInterval(timer);
      timer = null;
    };
    if (AppState.currentState === 'active') start();
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') start();
      else stop();
    });
    return () => {
      stop();
      sub.remove();
    };
  }, [on, refetch]);
}
