import { useQueryClient } from '@tanstack/react-query';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useRef, useState } from 'react';
import { AppState, Platform, type NativeEventSubscription } from 'react-native';
import { create } from 'zustand';

import {
  checkPayment,
  initializePayment,
  payFromWallet,
  verifyPayment,
} from '@/features/customer/api/checkoutApi';
import {
  inProgressReference,
  isLateRefund,
  isPaymentInProgress,
  planCarPay,
} from '@/features/customer/domain/carRental/carPay';
import { isPaidStatus } from '@/features/customer/domain/carRental/carStatus';
import {
  earlierUnclear,
  isPaymentUrl,
  nextPollDelay,
} from '@/features/customer/domain/checkout/paymentFlow';
import {
  cantSay,
  chargeHeld,
  chargeOpen,
  fromVerified,
  isDefinitiveFailure,
  leftUnpaid,
  startErrorWords,
} from '@/features/customer/domain/checkout/paymentStatus';
import {
  CANT_CHECK_EARLIER,
  NOT_SURE,
  NOT_TAKEN,
} from '@/features/customer/domain/checkout/walletPay';
import { checkoutKeys, customerKeys } from '@/features/customer/hooks/customerKeys';
import { openCheckout } from '@/features/customer/hooks/checkoutBrowser';
import { CAR_KIND, type RfqKind, type RfqRow } from '@/features/customer/hooks/rfqKinds';
import { useWalletUnclear, walletTries, walletTryKey } from '@/features/customer/hooks/walletTries';
import { carPayStore } from '@/features/customer/offline/carPayStore';
import { api, clock } from '@/shared/api/instance';

// Paying for a chosen car quote (status `matched`). Money rules as for bookings (payments rule):
// the redirect is never proof; "paid" only when the request itself reads paid on the server; a
// failure is final only when Paystack says failed or reversed. Before any new charge the app asks
// check-status and follows `planCarPay`: reopen this device's own checkout, wait on one that may
// still be paid, or start one only when nothing is open. Since web #254 the server guards it too:
// initialize reuses an open checkout or refuses with 409 `payment_in_progress`, which the app
// follows to that payment instead of an error; a payment landing after the request closed is
// refunded (verify says `refunded`). The reference (and its URL) is on disk before the browser
// opens; if that write fails, the browser doesn't open.
// From the wallet one request takes the money. A lost answer may have taken it: it is never called
// a failure, and the same request can be sent again.

export type CarPayState =
  | { kind: 'idle' }
  | { kind: 'starting' }
  | { kind: 'inBrowser' }
  | { kind: 'checking' }
  | { kind: 'paid' }
  /**
   * Not confirmed yet (a transfer clearing, an open checkout, or no answer): never pay again.
   * `taken`: Paystack took it, but it doesn't match, so our team is checking it.
   */
  | { kind: 'notYet'; taken?: true }
  /** Paystack said failed: nothing was taken. */
  | { kind: 'failed' }
  /** The payment arrived after the request closed: the server refunds it. */
  | { kind: 'refunded'; wallet?: 'back' | 'coming' }
  | { kind: 'error'; words: string };

const TRY_AGAIN = 'Couldn’t start payment. Check your connection and try again.';

type PayOnOpen = { id: string | null; ask: (id: string) => void; take: (id: string) => boolean };

/**
 * "Choose and pay" asks the request screen to open checkout once. In memory, never a link
 * parameter, so nothing outside the app can open a checkout.
 */
export const usePayOnOpen = create<PayOnOpen>((set, get) => ({
  id: null,
  ask(id) {
    set({ id });
  },
  take(id) {
    if (get().id !== id) return false;
    set({ id: null });
    return true;
  },
}));

const sleep = (ms: number) =>
  new Promise<void>((r) => {
    setTimeout(r, ms);
  });

export function useRfqPayment<R extends RfqRow, B>(
  kind: RfqKind<R, B>,
  userId: string,
  id: string,
  matched: boolean,
): {
  state: CarPayState;
  pay: () => void;
  /** Pay from the wallet: `shown` is the total on the screen. */
  payWithWallet: (shown: number) => void;
  /** A wallet payment got no clear answer: it may have been taken. */
  unsure: boolean;
  checkAgain: () => void;
  paymentOpen: () => Promise<'clear' | 'open' | 'taken' | 'unknown'>;
} {
  const qc = useQueryClient();
  // Payment records are kept per service and request (ids are unique per table, not across).
  const payKey = `${kind.requestType}:${id}`;
  const tryKey = walletTryKey(userId, kind.requestType, id);
  const [state, setState] = useState<CarPayState>({ kind: 'idle' });
  const alive = useRef(true);
  // Single flight: a second tap before React re-renders must not start another charge.
  const busy = useRef(false);
  const appSub = useRef<NativeEventSubscription | null>(null);
  const unsure = useWalletUnclear(tryKey);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      appSub.current?.remove();
    };
  }, []);

  // A call, not a read: TypeScript would keep `alive.current` narrowed across an await.
  const here = () => alive.current;

  const set = (s: CarPayState) => {
    if (alive.current) setState(s);
  };

  const refresh = async () => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: kind.keys.one(userId, id) }),
      qc.invalidateQueries({ queryKey: kind.keys.list(userId) }),
      qc.invalidateQueries({ queryKey: customerKeys.money(userId) }),
    ]);
  };

  /** True once the request reads paid on the server. */
  const readsPaid = async () => {
    const r = await kind.get(api, id);
    return r.ok && isPaidStatus(r.value.status);
  };

  /** One verify, then the request polled on the shared schedule (up to 3 minutes). */
  const settle = async (reference: string, wallet = false) => {
    set({ kind: 'checking' });
    // Once they have left, a page opened since may have saved a newer payment: that one stays.
    const mine = () => (here() ? undefined : reference);
    const v = await verifyPayment(api, reference);
    if (v.ok && isLateRefund(v.value)) {
      await carPayStore.drop(userId, payKey, mine()).catch(() => undefined);
      await refresh();
      set(
        wallet
          ? { kind: 'refunded', wallet: v.value.status === 'refunded' ? 'back' : 'coming' }
          : { kind: 'refunded' },
      );
      return;
    }
    if (v.ok && isDefinitiveFailure(v.value)) {
      await carPayStore.drop(userId, payKey, mine()).catch(() => undefined);
      set({ kind: 'failed' });
      return;
    }
    const held = v.ok ? chargeHeld(fromVerified(v.value), v.value.provider_status) : null;
    // They closed Paystack without paying: Pay comes back if this phone can open that same page
    // again, or the server has closed it. One opened elsewhere may still be paid there.
    let unpaid = v.ok && leftUnpaid(v.value);
    if (v.ok && unpaid && v.value.status !== 'failed') {
      const s = await carPayStore.get(userId, payKey).catch(() => null);
      unpaid = s?.reference === reference && isPaymentUrl(s.url);
    }
    const began = Date.now();
    for (let attempt = 0; alive.current; attempt += 1) {
      if (await readsPaid()) {
        await carPayStore.drop(userId, payKey, mine()).catch(() => undefined);
        await refresh();
        set({ kind: 'paid' });
        return;
      }
      const wait = nextPollDelay(Date.now() - began, attempt);
      if (wait === null || ((held !== null || unpaid) && attempt >= 2)) break;
      await sleep(wait);
    }
    if (unpaid) set({ kind: 'idle' });
    else set(held === 'taken' ? { kind: 'notYet', taken: true } : { kind: 'notYet' });
  };

  const openBrowser = (url: string) =>
    new Promise<void>((resolve) => {
      set({ kind: 'inBrowser' });
      if (Platform.OS === 'android') {
        // The Custom Tab resolves at once; coming back is the app turning active.
        appSub.current?.remove();
        appSub.current = AppState.addEventListener('change', (s) => {
          if (s !== 'active') return;
          appSub.current?.remove();
          appSub.current = null;
          resolve();
        });
      }
      openCheckout(url)
        .then((res) => {
          if (Platform.OS !== 'android' && res.type !== WebBrowser.WebBrowserResultType.OPENED)
            resolve();
        })
        .catch(() => {
          appSub.current?.remove();
          appSub.current = null;
          resolve();
        });
    });

  /** A new charge: initialise, save the reference, then (only then) open the checkout. */
  const startNew = async () => {
    // They left before it was asked for: nothing is started behind their back.
    if (!here()) return;
    const gen = carPayStore.generation();
    const r = await initializePayment(api, kind.requestType, id);
    if (!r.ok) {
      // Another checkout is open or paid but not settled yet: check that one, never charge again.
      if (isPaymentInProgress(r.error)) {
        const ref = inProgressReference(r.error);
        if (ref === null) {
          set({ kind: 'notYet' });
          return;
        }
        // Kept on disk like a reference we started, so a reopened screen settles it too. No URL:
        // this device never opened that checkout, so it is checked, never reopened.
        await carPayStore
          .put(userId, payKey, { reference: ref, url: '', startedAt: clock.serverNow() }, gen)
          .catch(() => undefined);
        if (!here()) return;
        await settle(ref);
        return;
      }
      set({ kind: 'error', words: startErrorWords(r.error) });
      return;
    }
    const { reference, payment_url: url } = r.value.payment;
    if (!isPaymentUrl(url)) {
      set({ kind: 'error', words: TRY_AGAIN });
      return;
    }
    try {
      await carPayStore.put(userId, payKey, { reference, url, startedAt: clock.serverNow() }, gen);
    } catch {
      // Without the reference on disk a checkout we can't find again is never opened.
      set({ kind: 'error', words: 'Couldn’t save this payment on your phone. Try again.' });
      return;
    }
    // They left: kept on disk and settled when they come back, never opened over another page.
    if (!here()) return;
    await openBrowser(url);
    await settle(reference);
  };

  const run = (work: () => Promise<void>) => {
    if (busy.current) return;
    busy.current = true;
    void work().finally(() => {
      busy.current = false;
    });
  };

  const pay = () => {
    run(async () => {
      set({ kind: 'starting' });
      // A wallet payment sent before they left and came back: its answer comes first.
      await walletTries.settled(tryKey);
      const [c, stored] = await Promise.all([
        checkPayment(api, kind.requestType, id),
        carPayStore.get(userId, payKey),
      ]);
      const plan = planCarPay(c.ok ? c.value : null, stored, clock.serverNow());
      switch (plan.kind) {
        case 'cantCheck':
          set({ kind: 'error', words: TRY_AGAIN });
          return;
        case 'paid':
        case 'wait':
          await settle(plan.reference);
          return;
        case 'reopen':
          if (!here()) return;
          await openBrowser(plan.url);
          await settle(plan.reference);
          return;
        case 'verifyThenStart': {
          const v = await verifyPayment(api, plan.reference);
          if (!v.ok) {
            set({ kind: 'error', words: TRY_AGAIN });
            return;
          }
          if (v.value.verified || chargeOpen(fromVerified(v.value), v.value.provider_status)) {
            await settle(plan.reference);
            return;
          }
          if (cantSay(v.value)) {
            set({ kind: 'error', words: CANT_CHECK_EARLIER });
            return;
          }
          await startNew();
          return;
        }
        case 'start':
          await startNew();
          return;
      }
    });
  };

  const payWithWallet = (shown: number) => {
    run(async () => {
      const cantTell = () => {
        set({ kind: 'error', words: walletTries.isUnclear(tryKey) ? NOT_SURE : NOT_TAKEN });
      };
      set({ kind: 'starting' });
      await walletTries.settled(tryKey);
      const c = await checkPayment(api, kind.requestType, id);
      if (!c.ok) {
        cantTell();
        return;
      }
      if (c.value.hasPaid) {
        walletTries.clear(tryKey);
        await settle(c.value.payment.reference, c.value.payment.provider === 'wallet');
        return;
      }
      if (c.value.hasPending) {
        const { reference, created_at: startedIso } = c.value.payment;
        const v = await verifyPayment(api, reference);
        if (!v.ok) {
          cantTell();
          return;
        }
        if (v.value.verified || chargeOpen(fromVerified(v.value), v.value.provider_status)) {
          await settle(reference);
          return;
        }
        const verdict = fromVerified(v.value);
        if (earlierUnclear(verdict, v.value.provider_status, startedIso, clock.serverNow())) {
          set({ kind: 'error', words: CANT_CHECK_EARLIER });
          return;
        }
      }
      // They left before it was sent: nothing is taken behind their back.
      if (!here()) return;
      const gen = carPayStore.generation();
      const { answer } = await walletTries.send(tryKey, () =>
        payFromWallet(api, kind.requestType, id, shown),
      );
      switch (answer.next) {
        case 'confirm':
          // Kept so an app closed now still settles it when the request is opened again.
          await carPayStore
            .put(
              userId,
              payKey,
              { reference: answer.reference, url: '', startedAt: clock.serverNow() },
              gen,
            )
            .catch(() => undefined);
          await settle(answer.reference, true);
          return;
        case 'refunded':
          await refresh();
          set({ kind: 'refunded', wallet: answer.pending ? 'coming' : 'back' });
          return;
        case 'already_paid': {
          const now = await checkPayment(api, kind.requestType, id);
          if (now.ok && now.value.hasPaid) await settle(now.value.payment.reference);
          else {
            await refresh();
            set({ kind: 'notYet' });
          }
          return;
        }
        case 'look_again':
          await Promise.all([
            refresh(),
            qc.invalidateQueries({ queryKey: checkoutKeys.serviceCharge(kind.requestType) }),
          ]);
          set({ kind: 'error', words: answer.words });
          return;
        case 'stop':
          await refresh();
          set({ kind: 'error', words: answer.words });
          return;
        case 'try_again':
          set({ kind: 'error', words: answer.words });
      }
    });
  };

  const checkAgain = () => {
    run(async () => {
      await walletTries.settled(tryKey);
      const [c, stored] = await Promise.all([
        checkPayment(api, kind.requestType, id),
        carPayStore.get(userId, payKey),
      ]);
      const ref =
        c.ok && (c.value.hasPaid || c.value.hasPending)
          ? c.value.payment.reference
          : stored?.reference;
      if (c.ok && c.value.hasPaid) {
        walletTries.clear(tryKey);
      }
      if (ref !== undefined) {
        await settle(ref, c.ok && c.value.hasPaid && c.value.payment.provider === 'wallet');
        return;
      }
      if (await readsPaid()) {
        await refresh();
        set({ kind: 'paid' });
      } else set({ kind: 'idle' });
    });
  };

  // A payment left open (app closed in the browser): settle it once when the screen opens.
  const resumed = useRef(false);
  useEffect(() => {
    if (!matched || resumed.current || userId === '') return;
    resumed.current = true;
    void carPayStore.get(userId, payKey).then((s) => {
      if (!here()) return;
      if (s === null) {
        // They left before a wallet payment was answered: ask how it ended, and only ask.
        if (walletTries.isUnclear(tryKey)) checkAgain();
        return;
      }
      run(() => settle(s.reference));
    });
    // settle and run are recreated each render; this runs once per screen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matched, userId, id]);

  /**
   * Before cancelling a chosen quote: is a payment for it possibly under way anywhere (the web,
   * another phone, before a sign-out)? 'open' when the server has a completed one or a recent
   * pending one, 'taken' when our team is checking it (and the page says so);
   * 'unknown' when it couldn't say. Only 'clear' may cancel.
   */
  const paymentOpen = async (): Promise<'clear' | 'open' | 'taken' | 'unknown'> => {
    await walletTries.settled(tryKey);
    const c = await checkPayment(api, kind.requestType, id);
    if (!c.ok) return 'unknown';
    const plan = planCarPay(c.value, null, clock.serverNow());
    // A wallet payment whose answer was lost may still land.
    if (plan.kind === 'start') return walletTries.mayStillLand(tryKey) ? 'open' : 'clear';
    if (plan.kind === 'paid' || plan.kind === 'cantCheck') return 'open';
    // Paystack says whether it is a transfer still clearing, or one our team has to check.
    const recent = plan.kind !== 'verifyThenStart';
    const v = await verifyPayment(api, plan.reference);
    if (!v.ok) return recent ? 'open' : 'unknown';
    if (v.value.verified) return 'open';
    const held = chargeHeld(fromVerified(v.value), v.value.provider_status);
    if (held === 'taken') {
      set({ kind: 'notYet', taken: true });
      return 'taken';
    }
    if (held === 'clearing' || recent) return 'open';
    return cantSay(v.value) ? 'unknown' : 'clear';
  };

  return { state, pay, payWithWallet, unsure, checkAgain, paymentOpen };
}

/** Car rental's name, kept for the car screens. */
export const useCarPayment = (userId: string, id: string, matched: boolean) =>
  useRfqPayment(CAR_KIND, userId, id, matched);
