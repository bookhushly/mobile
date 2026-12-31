import {
  useInfiniteQuery,
  useQuery,
  type InfiniteData,
  type UseQueryOptions,
} from '@tanstack/react-query';
import { useEffect, useMemo } from 'react';

import {
  activityEntry,
  activityList,
  addOptions,
  getBalance,
  withdrawOptions,
} from '@/features/customer/api/balanceApi';
import { CustomerLoadError, customerKeys } from '@/features/customer/hooks/customerKeys';
import { apiErrorOf, discoverRetry } from '@/features/customer/hooks/discoverRetry';
import { useFocusRefetch } from '@/features/customer/hooks/useFocusRefetch';
import { balanceStore } from '@/features/customer/offline/balanceStore';
import type {
  Activity,
  ActivityDetail,
  ActivityPage,
  Balance,
  CanAdd,
  CanWithdraw,
} from '@/features/customer/schemas/balance';
import { api, clock } from '@/shared/api/instance';
import type { ApiError } from '@/shared/lib/errors';
import type { Result } from '@/shared/lib/result';

const STALE_MS = 15_000;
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
function useSeenBalance(userId: string, refetchInterval: Interval) {
  return useQuery<Seen>({
    ...moneyQuery,
    queryKey: customerKeys.balance(userId),
    queryFn: async () => {
      const gen = balanceStore.generation();
      return { balance: await read(getBalance(api)), at: clock.serverNow(), gen };
    },
    enabled: userId !== '',
    refetchInterval,
  });
}

/** The balance on its own. `watch`: money may be on its way in, so it is looked at again. */
export function useWalletBalance(userId: string, isFocused: boolean, watch = false) {
  const q = useSeenBalance(userId, ({ state }) =>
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
  const activity = useInfiniteQuery<
    ActivityPage,
    Error,
    InfiniteData<ActivityPage, string | null>,
    ReturnType<typeof customerKeys.activity>,
    string | null
  >({
    ...moneyQuery,
    queryKey: customerKeys.activity(userId),
    queryFn: ({ pageParam }) => read(activityList(api, pageParam)),
    initialPageParam: null,
    getNextPageParam: (last) => last.next,
    enabled: userId !== '',
    refetchInterval: (q) =>
      isFocused && isMoving(q.state.data?.pages.flatMap((p) => p.data)) ? WATCH_MS : false,
  });
  const entries = useMemo(() => activity.data?.pages.flatMap((p) => p.data), [activity.data]);
  const watch = isFocused && isMoving(entries) ? WATCH_MS : false;
  const balance = useSeenBalance(userId, watch);
  const withdraw = useQuery({
    ...moneyQuery,
    queryKey: customerKeys.withdrawOptions(userId),
    queryFn: () => read(withdrawOptions(api)),
    enabled: userId !== '',
    refetchInterval: watch,
  });
  const add = useQuery({
    ...moneyQuery,
    queryKey: customerKeys.addOptions(userId),
    queryFn: () => read(addOptions(api)),
    enabled: userId !== '',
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
  const first = activity.data?.pages[0]?.data;
  const fresh = !balance.isError && !activity.isError;
  useEffect(() => {
    if (!fresh || seen === undefined || first === undefined) return;
    void balanceStore
      .save(userId, { savedAt: seen.at, balance: seen.balance, entries: first }, seen.gen)
      .catch(() => undefined);
  }, [userId, fresh, seen, first]);

  const older = unseen ? saved.data : undefined;
  const status =
    seen !== undefined
      ? balance.isError
        ? 'lost'
        : 'ready'
      : !unseen || saved.isPending
        ? 'loading'
        : older == null
          ? 'never'
          : 'lost';
  const listed = entries ?? older?.entries;
  return {
    status: userId === '' ? 'never' : status,
    wallet: seen?.balance ?? older?.balance ?? null,
    at: seen?.at ?? older?.savedAt ?? 0,
    entries: listed,
    listFailed: activity.isError && listed === undefined,
    canWithdraw: withdraw.isError ? undefined : withdraw.data,
    canAdd: add.isError ? undefined : add.data,
    settled: !activity.isPending && !withdraw.isPending && !add.isPending,
    // Either read says it: the list alone may be the one that failed.
    vendor: seen?.balance.vendor === true || isVendorWallet(apiErrorOf(activity.error)),
    trying: balance.isFetching,
    hasMore: activity.hasNextPage && status === 'ready',
    loadingMore: activity.isFetchingNextPage,
    moreFailed: activity.isFetchNextPageError,
    loadMore: () => {
      if (!activity.isFetching) void activity.fetchNextPage();
    },
    refresh,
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
