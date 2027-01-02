import { useQuery } from '@tanstack/react-query';
import { useCallback, useState } from 'react';

import { gateKeys } from '@/features/gate/api/keys';
import { loadScannableEvents, type ScannableEvent } from '@/shared/api/scannableEvents';
import { withDeadline } from '@/shared/lib/deadline';
import type { ApiError } from '@/shared/lib/errors';
import { err } from '@/shared/lib/result';
import { scannerDb } from '@/shared/supabase/scannerDb';

/** Database reads have no time limit of their own; venue Wi-Fi can hold one open for ever. */
const LOAD_TIMEOUT_MS = 10_000;

type State =
  { status: 'loading' } | { status: 'error' } | { status: 'ready'; events: ScannableEvent[] };

// Carries the typed ApiError (has `kind`) so the query retry policy can classify it.
class EventsError extends Error {
  readonly kind: ApiError['kind'];
  constructor(readonly apiError: ApiError) {
    super(`events load failed: ${apiError.kind}`);
    this.kind = apiError.kind;
  }
}

export function useScannableEvents(userId: string | null): {
  state: State;
  /** Nothing from the server yet and a try has failed: the lists on this phone may stand in. */
  unreachable: boolean;
  refreshing: boolean;
  /** Resolves to the fresh list, or null when the refetch failed. */
  refresh: () => Promise<ScannableEvent[] | null>;
} {
  const q = useQuery({
    queryKey: gateKeys.events(userId ?? ''),
    enabled: userId !== null,
    queryFn: async () => {
      const r = await withDeadline(
        loadScannableEvents(scannerDb, userId ?? ''),
        LOAD_TIMEOUT_MS,
        () => err<ApiError>({ kind: 'timeout' }),
      );
      if (!r.ok) throw new EventsError(r.error);
      return r.value;
    },
  });
  const { refetch } = q;
  // Stable: the scanner route runs an effect keyed on it.
  const refresh = useCallback(async () => {
    const r = await refetch();
    return r.isError ? null : (r.data ?? null);
  }, [refetch]);
  let state: State = { status: 'loading' };
  if (q.data !== undefined) state = { status: 'ready', events: q.data };
  // Paused: the phone is offline, so the load never starts. Said, not left loading forever.
  else if (q.isError || q.fetchStatus === 'paused') state = { status: 'error' };
  // A refusal is an answer, not a bad connection: nothing stands in for it.
  const refused = q.failureReason instanceof EventsError && q.failureReason.kind === 'forbidden';
  const failedNow =
    q.data === undefined && !refused && (q.failureCount > 0 || q.fetchStatus === 'paused');
  // Kept until the list arrives: trying again must not swap the saved lists for loading rows.
  const [failedFor, setFailedFor] = useState<string | null>(null);
  if (failedNow && failedFor !== userId) setFailedFor(userId);
  if (q.data !== undefined && failedFor !== null) setFailedFor(null);
  const unreachable =
    q.data === undefined && !refused && (failedNow || (userId !== null && failedFor === userId));
  return {
    state,
    unreachable,
    refreshing: q.isRefetching,
    refresh,
  };
}
