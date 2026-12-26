import { useEffect, useState } from 'react';

/** How long the list may be held back for what sits above it. */
export const HOLD_MS = 2000;

type View<T> = { is: 'held' } | { is: 'late'; reads: T } | { is: 'settled' };

/**
 * Once a list can be tapped, nothing may move under the finger. So the page is held until every
 * read has answered, for `HOLD_MS` at most. After that it shows what had arrived and stays that
 * way: answers that come later wait until the person leaves and comes back, or refreshes.
 */
export function useSteadyReads<T>({
  listed,
  ready,
  focused,
  reads,
}: {
  /** There is a list to show: the wait is counted from here. */
  listed: boolean;
  /** Every read has answered or failed. */
  ready: boolean;
  focused: boolean;
  reads: T;
}): {
  /** null while held. `settled` is false for a page shown before every read had answered. */
  shown: { reads: T; settled: boolean } | null;
  /** After a refresh the person asked for: show what it brought. */
  release: () => void;
} {
  const [view, setView] = useState<View<T>>({ is: 'held' });
  const [timeUp, setTimeUp] = useState(false);
  const waiting = listed && view.is === 'held' && !timeUp;
  useEffect(() => {
    if (!waiting) return;
    const t = setTimeout(() => {
      setTimeUp(true);
    }, HOLD_MS);
    return () => {
      clearTimeout(t);
    };
  }, [waiting]);
  // Settles once: a later refresh or heart never takes the lead away while it reads again.
  if (listed && ready && (view.is === 'held' || (view.is === 'late' && !focused)))
    setView({ is: 'settled' });
  else if (listed && timeUp && view.is === 'held') setView({ is: 'late', reads });
  return {
    shown:
      view.is === 'held'
        ? null
        : view.is === 'late'
          ? { reads: view.reads, settled: false }
          : { reads, settled: true },
    release: () => {
      setView((v) => (v.is === 'late' ? { is: 'held' } : v));
    },
  };
}
