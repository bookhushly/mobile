import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';

import {
  activityList,
  addOptions,
  getBalance,
  getTopup,
  startTopup,
} from '@/features/customer/api/balanceApi';
import {
  isEnded,
  topupAnswer,
  topupName,
  topupView,
  type TopupView,
  type WayKey,
} from '@/features/customer/domain/balance/addMoney';
import { checkoutAndBack } from '@/features/customer/hooks/checkoutBrowser';
import { customerKeys } from '@/features/customer/hooks/customerKeys';
import { apiErrorOf } from '@/features/customer/hooks/discoverRetry';
import { holdPayScreen } from '@/features/customer/hooks/openPayScreens';
import { endTopup, TOPUP } from '@/features/customer/hooks/topupEnd';
import { moneyQuery, read } from '@/features/customer/hooks/useBalance';
import { useFocusRefetch } from '@/features/customer/hooks/useFocusRefetch';
import { useServerMinute } from '@/features/customer/hooks/useServerNow';
import { intentStore } from '@/features/customer/offline/intentStore';
import { topupStore, type Started } from '@/features/customer/offline/topupStore';
import type { Activity, StartedTopup } from '@/features/customer/schemas/balance';
import { api, clock } from '@/shared/api/instance';
import type { ApiError } from '@/shared/lib/errors';

const TOPUP_STALE_MS = 10_000;

export type AddSaid = { heading: string; line: string; signIn: boolean };
/** Paystack's page was opened for it, and they are back. `since`: from when. */
export type Watched = Started & { since: number };

const say = (heading: string, line: string, signIn = false): AddSaid => ({ heading, line, signIn });
const NOT_OPENED = say(
  'The payment page didn’t open',
  'Nothing was taken. Check your connection, then try again.',
);
const NO_SPACE = say(
  'Your phone couldn’t save this payment',
  'Nothing was taken. Free up some space, then try again.',
);

/** Why the page didn't open, when nothing was taken either way. */
function cantOpen(e: ApiError | null): AddSaid {
  if (e?.kind === 'auth')
    return say('You’re signed out', 'Sign in again to add money. Nothing was taken.', true);
  if (e?.kind === 'rateLimited')
    return say(
      'That’s too many tries for now',
      'Nothing was taken. Wait a little, then try again.',
    );
  return NOT_OPENED;
}

function refusalOf(e: ApiError): AddSaid {
  const body = 'body' in e ? e.body : undefined;
  const words =
    typeof body === 'object' && body !== null && 'error' in body && typeof body.error === 'string'
      ? body.error
      : 'Nothing was taken. Check the amount, then try again.';
  return say('You can’t add this', words);
}

/** What can be added now, and how. */
export function useAddOptions(userId: string, isFocused: boolean) {
  const q = useQuery({
    ...moneyQuery,
    queryKey: customerKeys.addOptions(userId),
    queryFn: () => read(addOptions(api)),
    enabled: userId !== '',
  });
  useFocusRefetch(isFocused && userId !== '', q);
  return q;
}

/** Starting a top-up: its key and its id are on this phone before Paystack's page opens. */
export function useAddMoney(userId: string) {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<AddSaid | null>(null);
  const [watched, setWatched] = useState<Watched | null>(null);
  /** What they chose last, for when they try again. */
  const [chosen, setChosen] = useState<{ amount: number; method: WayKey } | null>(null);
  const sending = useRef(false);
  const here = useRef(true);
  /** Lets go of the top-up this page is asking about. */
  const release = useRef<() => void>(() => undefined);
  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
      release.current();
    };
  }, []);

  const gone = () => !here.current;
  const pay = async ({ id, amount, method }: StartedTopup, url: string) => {
    const started = { id, amount, method };
    try {
      await topupStore.put(userId, started);
    } catch {
      setSaid(NO_SPACE);
      return;
    }
    // They left while it was being saved: Paystack isn't opened over something else.
    if (gone()) return;
    // Before Paystack opens: coming back to the app is itself when open top-ups are asked about.
    release.current();
    release.current = holdPayScreen(userId, TOPUP, id);
    const back = await checkoutAndBack(url);
    if (gone() || back === 'failed') release.current();
    if (back === 'failed') setSaid(NOT_OPENED);
    else setWatched({ ...started, since: clock.serverNow() });
  };

  /** `again`: the kept key may be for one that is finished. Then a new one is made, once. */
  const attempt = async (amount: number, method: WayKey, again: boolean): Promise<void> => {
    const what = topupName(amount, method);
    let key: string;
    try {
      ({ key } = await intentStore.open(userId, what));
    } catch {
      setSaid(NO_SPACE);
      return;
    }
    const r = await startTopup(api, { amount, method, key });
    // They left before the page was ready: it isn't opened over something else.
    if (!here.current) return;
    switch (topupAnswer(r)) {
      case 'open':
        if (r.ok && r.value.checkout_url !== null) await pay(r.value, r.value.checkout_url);
        return;
      case 'new_key':
        await intentStore.close(userId, what).catch(() => undefined);
        if (again) await attempt(amount, method, false);
        else setSaid(NOT_OPENED);
        return;
      case 'ask_again':
        setSaid(cantOpen(r.ok ? null : r.error));
        return;
      case 'refused':
        if (!r.ok) setSaid(refusalOf(r.error));
        // The page may be out of date: what can be added is read again.
        void qc.invalidateQueries({ queryKey: customerKeys.money(userId) });
    }
  };

  return {
    busy,
    said,
    watched,
    chosen,
    clear: () => {
      setSaid(null);
    },
    /** Back to the form. */
    again: () => {
      release.current();
      setWatched(null);
      setSaid(null);
    },
    add: async (amount: number, method: WayKey) => {
      if (sending.current) return;
      sending.current = true;
      setBusy(true);
      setSaid(null);
      setChosen({ amount, method });
      try {
        await attempt(amount, method, true);
      } finally {
        sending.current = false;
        setBusy(false);
      }
    },
  };
}

/** One top-up after Paystack's page. Coming back never means they paid: our server is asked. */
export function useTopup(
  userId: string,
  watched: Watched,
  name: string | null,
  isFocused: boolean,
): { view: TopupView; loading: boolean } {
  const qc = useQueryClient();
  const now = useServerMinute();
  const statusOf = (s: { data: string | undefined; error: Error | null }) =>
    s.data ?? (apiErrorOf(s.error)?.kind === 'notFound' ? 'not_found' : 'pending');
  const viewOf = (status: string, at: number) =>
    topupView({
      status,
      amount: watched.amount,
      method: watched.method,
      name,
      since: watched.since,
      now: at,
    });
  const q = useQuery({
    ...moneyQuery,
    queryKey: customerKeys.topup(userId, watched.id),
    queryFn: async () => (await read(getTopup(api, watched.id))).status,
    staleTime: TOPUP_STALE_MS,
    refetchInterval: ({ state }) => viewOf(statusOf(state), clock.serverNow()).poll ?? false,
  });
  useFocusRefetch(isFocused, q);
  const status = statusOf(q);
  const ended = isEnded(status);
  const { id, amount, method } = watched;
  useEffect(() => {
    if (ended) void endTopup(qc, userId, { id, amount, method });
  }, [ended, qc, userId, id, amount, method]);
  return { view: viewOf(status, now), loading: q.isPending };
}

/**
 * The wallet as it is once the money is in: read after that, never from before. `had` is what they
 * had, or null when something else has moved since and it can't be told.
 */
export function useAfterTopup(userId: string, { id, amount }: Started) {
  return useQuery({
    ...moneyQuery,
    queryKey: customerKeys.afterTopup(userId, id),
    staleTime: Infinity,
    queryFn: async (): Promise<{ balance: number; had: number | null; entries: Activity[] }> => {
      const [wallet, list] = await Promise.all([read(getBalance(api)), activityList(api, null)]);
      const balance = wallet.known?.spendable ?? wallet.balance;
      const entries = list.ok ? list.value.data : [];
      const alone = entries[0]?.id === id && balance >= amount;
      return {
        balance,
        had: alone ? (Math.round(balance * 100) - Math.round(amount * 100)) / 100 : null,
        entries,
      };
    },
  });
}
