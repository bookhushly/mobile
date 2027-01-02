import { useState } from 'react';
import { Alert, Linking } from 'react-native';

import { useVendorSession } from '@/features/vendor/hooks/VendorContext';
import { VendorError } from '@/features/vendor/hooks/useVendorRequests';
import { KIND_WORD } from '@/features/vendor/ui/kindWords';
import { clock } from '@/shared/api/instance';
import { lagosToday } from '@/shared/lib/lagosDay';
import { untilOffline } from '@/shared/lib/untilOffline';

// What every vendor container shares: who, the top of a Today, a query as a load state, links out.

export const SUPPORT_EMAIL = 'support@bookhushly.com';

export function useWho() {
  const { vendor } = useVendorSession();
  return { vendorId: vendor.id, kind: vendor.kind };
}

type Query<T> = {
  isError: boolean;
  fetchStatus: 'fetching' | 'paused' | 'idle';
  error: unknown;
  data: T | undefined;
  refetch: () => Promise<unknown>;
};

/**
 * One item as a screen's load state. A refresh that fails keeps what is already shown (an address
 * and a phone number matter most on a weak signal); only the server saying it's gone replaces it.
 * Offline with nothing to show is an error with Retry, not a spinner that never ends.
 */
export function itemLoad<T>(q: Query<T>) {
  const notFound = q.isError && q.error instanceof VendorError && q.error.kind === 'notFound';
  if (q.data !== undefined && !notFound) return { status: 'ready', data: q.data } as const;
  if (q.isError || q.fetchStatus === 'paused')
    return { status: 'error', notFound, retry: () => void q.refetch() } as const;
  return { status: 'loading' } as const;
}

/** A list as the screens' load state, with pull-to-refresh. A failed refresh keeps the list. */
export function useLoad<T>(q: Query<T>) {
  const [refreshing, setRefreshing] = useState(false);
  if (q.data === undefined)
    return q.isError || q.fetchStatus === 'paused'
      ? ({ status: 'error', retry: () => void q.refetch() } as const)
      : ({ status: 'loading' } as const);
  return {
    status: 'ready' as const,
    data: q.data,
    refreshing,
    refresh: () => {
      setRefreshing(true);
      void untilOffline(q.refetch()).finally(() => {
        setRefreshing(false);
      });
    },
  };
}

export function useTop() {
  const { vendor } = useVendorSession();
  const nowMs = clock.serverNow();
  return {
    businessName: vendor.name,
    kindWord: KIND_WORD[vendor.kind],
    today: lagosToday(nowMs),
    nowMs,
  };
}

/** Open a link the phone may not handle (no mail app on many iPads): say what to do instead. */
export function openOr(url: string, title: string, fallback: string) {
  Linking.openURL(url).catch(() => {
    Alert.alert(title, fallback);
  });
}

export type TodayNav = {
  onOpenBookings: () => void;
  onOpenBooking: (id: string) => void;
  onOpenEvents: () => void;
};
