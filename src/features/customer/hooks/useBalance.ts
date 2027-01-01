import { useMutation, useQuery, useQueryClient, type UseQueryOptions } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';

import {
  activityEntry,
  activityList,
  addOptions,
  getBalance,
  withdrawOptions,
} from '@/features/customer/api/balanceApi';
import {
  withNewest,
  withOlder,
  type Listed,
} from '@/features/customer/domain/balance/activityPages';
import { CustomerLoadError, customerKeys } from '@/features/customer/hooks/customerKeys';
import { apiErrorOf, discoverRetry } from '@/features/customer/hooks/discoverRetry';
import { useFocusRefetch } from '@/features/customer/hooks/useFocusRefetch';
import { balanceStore } from '@/features/customer/offline/balanceStore';
import type {
  Activity,
  ActivityDetail,
  Balance,
  CanAdd,
  CanWithdraw,
} from '@/features/customer/schemas/balance';
import { api, clock } from '@/shared/api/instance';
import type { ApiError } from '@/shared/lib/errors';
import type { Result } from '@/shared/lib/result';

const STALE_MS = 15_000;
// `refetchOnWindowFocus: isFocused` below: a tab stays mounted once opened, so coming back to the app
// on another tab read all of this again. Opening the page reads what has gone stale
// (useFocusRefetch).
/** While money is on its way the page looks again by itself. */
export const WATCH_MS = 20_000;

// `always`: with no connection a read fails, so the page can say so. By default it would wait
// silently behind an old balance. The API client already retries, so the query doesn't.
export const moneyQuery = {
  networkMode: 'always',
  staleTime: STALE_MS,
  retry: discoverRetry,
} as const;

export async function read<T>(answer: Promise<Result<T, ApiError>>): Promise<T> {
  const r = await answer;
  if (!r.ok) throw new CustomerLoadError(r.error);
  return r.value;
}

const isMoving = (entries: readonly Activity[] | undefined): boolean =>
  entries?.some((e) => e.status === 'on_its_way' || e.status === 'checking') === true;

/** An approved vendor's money is in their earnings: they have no customer wallet. */
export const isVendorWallet = (e: ApiError | null): boolean =>
  e !== null && 'code' in e && e.code === 'vendor_wallet';

/** `at`: when it was read. `gen`: taken before it was, so a sign-out meanwhile drops the save. */
type Seen = { balance: Balance; at: number; gen: number };

type Interval = UseQueryOptions<Seen>['refetchInterval'];
function useSeenBalance(userId: string, isFocused: boolean, refetchInterval: Interval) {
  return useQuery<Seen>({
    ...moneyQuery,
    queryKey: customerKeys.balance(userId),
    queryFn: async () => {
      const gen = balanceStore.generation();
      return { balance: await read(getBalance(api)), at: clock.serverNow(), gen };
    },
    enabled: userId !== '',
    refetchOnWindowFocus: isFocused,
    refetchInterval,
  });
}

/** The balance on its own. `watch`: money may be on its way in, so it is looked at again. */
export function useWalletBalance(userId: string, isFocused: boolean, watch = false) {
  const q = useSeenBalance(userId, isFocused, ({ state }) =>
    isFocused && (watch || state.status === 'error') ? WATCH_MS : false,
  );
  useFocusRefetch(isFocused && userId !== '', q);
  return {
    wallet: q.isError ? null : (q.data?.balance ?? null),
    /** The last one read, also when it can't be read now. */
    seen: q.data?.balance ?? null,
    /** An amount that isn't in yet, or is being read again. */
    reading: q.isFetching,
  };
}

export type WalletView = {
  /** `lost`: it can't be read now, and what is shown is older. `never`: nothing to show at all. */
  status: 'loading' | 'ready' | 'lost' | 'never';
  wallet: Balance | null;
  /** When `wallet` was read. */
  at: number;
  entries: Activity[] | undefined;
  /** The list couldn't be read and there is nothing older to show. */
  listFailed: boolean;
  canWithdraw: CanWithdraw | undefined;
  canAdd: CanAdd | undefined;
  /** The parts the state card is written from have all been read, or have failed. */
  settled: boolean;
  vendor: boolean;
  trying: boolean;
  hasMore: boolean;
  loadingMore: boolean;
  moreFailed: boolean;
  loadMore: () => void;
  refresh: () => Promise<unknown>;
};

/** Everything the Wallet page reads, and the last balance when it can't be read. */
export function useBalance(userId: string, isFocused: boolean): WalletView {
  const qc = useQueryClient();
  const listKey = customerKeys.activity(userId);
  /** They asked for a refresh themselves: what was listed further down is let go as well. */
  const startOver = useRef(false);
  const activity = useQuery<Listed>({
    ...moneyQuery,
    queryKey: listKey,
    queryFn: async () => {
      const over = startOver.current;
      startOver.current = false;
      const newest = await read(activityList(api, null));
      // Read after the answer: older ones may have been added while it was on its way.
      const before = over ? undefined : qc.getQueryData<Listed>(listKey);
      return withNewest(before, newest);
    },
    enabled: userId !== '',
    refetchOnWindowFocus: isFocused,
    // Further down nothing is read again, so looking again wouldn't change it.
    refetchInterval: ({ state: { data } }) =>
      isFocused && isMoving(data?.data.slice(0, data.top)) ? WATCH_MS : false,
  });
  const older = useMutation({
    networkMode: 'always',
    mutationFn: (after: string) => read(activityList(api, after)),
    onSuccess: (page, after) => {
      // The newest ones weren't read now, so how old they are stays as it was.
      const updatedAt = qc.getQueryState(listKey)?.dataUpdatedAt;
      qc.setQueryData<Listed>(listKey, (now) => now && withOlder(now, after, page), { updatedAt });
    },
  });
  const entries = activity.data?.data;
  const watch = isFocused && isMoving(entries?.slice(0, activity.data?.top)) ? WATCH_MS : false;
  const balance = useSeenBalance(userId, isFocused, watch);
  const withdraw = useQuery({
    ...moneyQuery,
    queryKey: customerKeys.withdrawOptions(userId),
    queryFn: () => read(withdrawOptions(api)),
    enabled: userId !== '',
    refetchOnWindowFocus: isFocused,
    refetchInterval: watch,
  });
  const add = useQuery({
    ...moneyQuery,
    queryKey: customerKeys.addOptions(userId),
    queryFn: () => read(addOptions(api)),
    enabled: userId !== '',
    refetchOnWindowFocus: isFocused,
  });
  const unseen = balance.isError && balance.data === undefined;
  const saved = useQuery({
    queryKey: customerKeys.savedBalance(userId),
    queryFn: () => balanceStore.load(userId),
    enabled: unseen && userId !== '',
    networkMode: 'always',
    staleTime: 0,
    retry: false,
  });

  const refetches = [balance.refetch, activity.refetch, withdraw.refetch, add.refetch];
  const refresh = () => Promise.all(refetches.map((again) => again()));
  useFocusRefetch(isFocused && userId !== '', {
    isStale: balance.isStale || activity.isStale || withdraw.isStale || add.isStale,
    refetch: refresh,
  });

  const seen = balance.data;
  const fresh = !balance.isError && !activity.isError;
  useEffect(() => {
    if (!fresh || seen === undefined || entries === undefined) return;
    void balanceStore
      .save(userId, { savedAt: seen.at, balance: seen.balance, entries }, seen.gen)
      .catch(() => undefined);
  }, [userId, fresh, seen, entries]);

  const kept = unseen ? saved.data : undefined;
  const status =
    seen !== undefined
      ? balance.isError
        ? 'lost'
        : 'ready'
      : !unseen || saved.isPending
        ? 'loading'
        : kept == null
          ? 'never'
          : 'lost';
  const listed = entries ?? kept?.entries;
  return {
    status: userId === '' ? 'never' : status,
    wallet: seen?.balance ?? kept?.balance ?? null,
    at: seen?.at ?? kept?.savedAt ?? 0,
    entries: listed,
    listFailed: activity.isError && listed === undefined,
    canWithdraw: withdraw.isError ? undefined : withdraw.data,
    canAdd: add.isError ? undefined : add.data,
    settled: !activity.isPending && !withdraw.isPending && !add.isPending,
    // Either read says it: the list alone may be the one that failed.
    vendor: seen?.balance.vendor === true || isVendorWallet(apiErrorOf(activity.error)),
    trying: balance.isFetching,
    hasMore: activity.data?.next != null && status === 'ready',
    loadingMore: older.isPending,
    moreFailed: older.isError,
    loadMore: () => {
      const after = activity.data?.next;
      if (after != null && !older.isPending) older.mutate(after);
    },
    refresh: () => {
      startOver.current = true;
      return refresh();
    },
  };
}

/** One entry and everything that happened to it. */
export function useWalletEntry(
  userId: string,
  id: string,
  isFocused: boolean,
): {
  entry: ActivityDetail | undefined;
  loading: boolean;
  gone: boolean;
  trying: boolean;
  refetch: () => Promise<unknown>;
} {
  const q = useQuery({
    ...moneyQuery,
    queryKey: customerKeys.activityEntry(userId, id),
    queryFn: () => read(activityEntry(api, id)),
    enabled: userId !== '' && id !== '',
    refetchInterval: ({ state: { data } }) =>
      isFocused && data !== undefined && isMoving([data]) ? WATCH_MS : false,
  });
  return {
    entry: q.data,
    loading: userId !== '' && id !== '' && q.isPending,
    gone: id === '' || apiErrorOf(q.error)?.kind === 'notFound',
    trying: q.isFetching,
    refetch: q.refetch,
  };
}
