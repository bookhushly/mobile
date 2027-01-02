import { useQueryClient } from '@tanstack/react-query';
import { refreshTrips } from '@/features/customer/hooks/useTrips';
import * as WebBrowser from 'expo-web-browser';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform, type NativeEventSubscription } from 'react-native';

import { cancelBooking } from '@/features/customer/api/bookingActionsApi';
import { cancelOutcome } from '@/features/customer/domain/actionOutcome';
import {
  checkPayment,
  initializePayment,
  payFromWallet,
  paymentState,
  verifyPayment,
} from '@/features/customer/api/checkoutApi';
import {
  acceptReuse,
  afterPendingVerify,
  earlierUnclear,
  flow,
  holdEndsAt as holdEnd,
  isPaymentUrl,
  planPay,
  type FlowEvent,
  type FlowState,
  type RowPayState,
} from '@/features/customer/domain/checkout/paymentFlow';
import {
  cantSay,
  chargeHeld,
  fromPaymentState,
  fromVerified,
  isDefinitiveFailure,
  startErrorAction,
  startErrorWords,
  type ChargeHeld,
  type PayVerdict,
} from '@/features/customer/domain/checkout/paymentStatus';
import {
  CANT_CHECK_EARLIER,
  NOT_SURE,
  NOT_TAKEN,
  PAYMENT_TAKEN,
  STILL_CLEARING,
} from '@/features/customer/domain/checkout/walletPay';
import { openCheckout } from '@/features/customer/hooks/checkoutBrowser';
import { checkoutKeys, customerKeys } from '@/features/customer/hooks/customerKeys';
import { holdPayScreen } from '@/features/customer/hooks/openPayScreens';
import { useServerNow } from '@/features/customer/hooks/useServerNow';
import { useWalletUnclear, walletTries, walletTryKey } from '@/features/customer/hooks/walletTries';
import { checkoutStore, type CheckoutEntry } from '@/features/customer/offline/checkoutStore';
import { api, clock } from '@/shared/api/instance';
import type { ApiError } from '@/shared/lib/errors';

// Spec P4–P8, P26, P29 (amended 4c.1). Money rules: one initialise per tap, only after
// check-status says there is no reusable reference; the reference is on disk before the browser
// opens; Done only from a fulfilled status poll; a hold past 25 min on the server clock never
// initialises. On return verify runs once, then status is polled; a failure is final only when
// Paystack says `failed`/`reversed` (V1).
//
// From the wallet there is no page to open: one request takes the money. A lost answer may have
// taken it, so it is never called a failure; Try again sends the same request, and the server
// never pays for a booking twice. After it, the same Checking: Done still needs a fulfilled status.

export type PayKind = 'hotel' | 'apartment' | 'event';

/**
 * What an explicit Cancel booking did (G1): cancelled; kept because a payment is (or may be) in
 * progress; refused by the server; or not done because an answer was lost (network, 5xx, 429).
 */
export type ReviewCancel = 'cancelled' | 'paymentInProgress' | 'refused' | 'notDone';

const HOLD_ENDED_WORDS = 'This hold has ended. Start again';
const START_FAILED_WORDS = 'Couldn’t start payment. Try again';

/** Steps where Pay (re)starts P4. Try again after a failure goes back to Review first (A1d). */
const PAYABLE: ReadonlySet<FlowState['step']> = new Set(['review', 'startError']);
/** Steps that leave an unpaid booking behind when the user walks away (P7). */
const LEAVE_CANCELS: ReadonlySet<FlowState['step']> = new Set([
  'review',
  'startError',
  'holdEnded',
]);

/**
 * P7 (amended A2a), the synchronous part: leaving cancels only a booking made on Select in this
 * session, read from disk, never paid for, ever, whose row still reads unpaid. leave() then asks
 * check-status before it cancels.
 */
function cancelsOnLeave(
  fromSelect: boolean,
  rowState: RowPayState | null,
  step: FlowState['step'],
  sawPayment: boolean,
  entryLoaded: boolean,
  e: CheckoutEntry | null,
): boolean {
  return (
    fromSelect &&
    rowState === 'unpaid' &&
    LEAVE_CANCELS.has(step) &&
    !sawPayment &&
    entryLoaded &&
    e !== null &&
    !e.paymentEverStarted &&
    e.payment === null
  );
}

export function usePayment(
  userId: string,
  kind: PayKind,
  bookingId: string,
  booking: {
    /** The booking row's `created_at`, when loaded; the cached entry's wins. */
    createdAt: string | null;
    /** Where Paystack sends the receipt; the cached entry's guest email wins. */
    email: string | null;
    /** For the entry written when none is cached (Pay now from Bookings, an adopted event). */
    title?: string;
    total?: number;
    /** What the loaded row says (A2): cancelled or paid never pays; only unpaid may cancel. */
    rowState: RowPayState | null;
    /** Reached from Select in this session (`?from=select`): only then may leaving cancel. */
    fromSelect: boolean;
  },
): {
  state: FlowState;
  pay: () => void;
  /** Pay from the wallet: `shown` is the total on the screen. */
  payWithWallet: (shown: number) => void;
  /** The payment being checked, or sent back, is from the wallet. */
  fromWallet: boolean;
  /** The last try was with the wallet, whatever came of it. */
  usedWallet: boolean;
  /** Why they are back on Review: nothing was taken, and something changed. */
  notice: string | null;
  /** The price moved: the row is the truth, not what this phone kept. */
  repriced: boolean;
  /** Failed → Review: Pay needs a fresh tap (A1d). */
  retry: () => void;
  checkAgain: () => void;
  leave: () => void;
  /** Cancel booking on Review (G1): the same checks as leave(), awaited, with the answer. */
  cancelNow: () => Promise<ReviewCancel>;
  /** leave() would cancel the booking now (P7): Review offers Cancel booking only then. */
  willCancelOnLeave: boolean;
  /** Stays: when Pay stops (epoch ms, server clock). Null for events, or while unknown. */
  holdEndsAt: number | null;
  /** Pay can start: the stay's age is known, its hold hasn't ended, the row isn't paid or cancelled. */
  canPay: boolean;
  /** The latest verify says Paystack is clearing this payment, or took it: Review warns (V4). */
  providerPending: boolean;
  /** It was taken, but it doesn't match: our team is checking it. Comes with `providerPending`. */
  taken: boolean;
  /** A wallet payment got no clear answer: it may have been taken. */
  unsure: boolean;
  entry: CheckoutEntry | null;
} {
  const qc = useQueryClient();
  const [state, setState] = useState<FlowState>({ step: 'review' });
  const current = useRef<FlowState>(state);
  const [entry, setEntry] = useState<CheckoutEntry | null>(null);
  const entryRef = useRef<CheckoutEntry | null>(null);
  const live = useRef(true);
  /** The cached entry has been read (it may be null). Until then leaving never cancels. */
  const entryLoaded = useRef(false);
  /** This mount saw a reference, or sent initialise: leaving must never cancel (P7). */
  const sawPayment = useRef(false);
  // Render-time copies of the two refs above, for `willCancelOnLeave`.
  const [sawPay, setSawPay] = useState(false);
  const [loaded, setLoaded] = useState(false);
  /** From the latest verify for this booking, if any (V4). */
  const [held, setHeld] = useState<ChargeHeld | null>(null);
  const appSub = useRef<NativeEventSubscription | null>(null);
  const [fromWallet, setFromWallet] = useState(false);
  const [usedWallet, setUsedWallet] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [repriced, setRepriced] = useState(false);
  /** The wallet total last sent, or null when the card was last used: what Try again repeats. */
  const walletShown = useRef<number | null>(null);
  /** Where this booking's wallet payment is remembered, also after they leave the page. */
  const tryKey = walletTryKey(userId, kind, bookingId);
  const unsure = useWalletUnclear(tryKey);
  const now = useServerNow();
  // A call, not a read: TypeScript would keep `live.current` narrowed across an await.
  const alive = useCallback(() => live.current, []);

  // Read after a send: the step it just moved to (not the narrowed one from before).
  const stepNow = useCallback((): FlowState['step'] => current.current.step, []);
  const send = useCallback(
    (ev: FlowEvent) => {
      if (!alive()) return;
      const next = flow(current.current, ev);
      if (next === current.current) return;
      current.current = next;
      setState(next);
    },
    [alive],
  );

  useEffect(() => {
    live.current = true;
    let on = true;
    void checkoutStore
      .get(userId, kind, bookingId)
      .then((e) => {
        if (!on) return;
        entryRef.current = e;
        entryLoaded.current = true;
        setLoaded(true);
        setEntry(e);
      })
      .catch(() => undefined);
    return () => {
      on = false;
      live.current = false;
      appSub.current?.remove();
      appSub.current = null;
    };
  }, [userId, kind, bookingId]);

  // Resume (P5) leaves this booking to this screen while it is open (A1).
  useEffect(() => holdPayScreen(userId, kind, bookingId), [userId, kind, bookingId]);

  const createdAt = entry?.createdAt ?? booking.createdAt;
  const holdEndsAt = kind === 'event' || createdAt === null ? null : holdEnd(kind, createdAt);
  // A stay whose age is unknown is not payable yet: on doubt we don't take money (P8).
  const holdUnknown = kind !== 'event' && createdAt === null;
  const email = entry?.guestEmail ?? booking.email;
  const { title, total, rowState, fromSelect } = booking;
  const rowSettled = rowState === 'paid' || rowState === 'cancelled';
  const holdEnded = holdEndsAt !== null && now >= holdEndsAt;
  // After a lost wallet answer Pay stays: it asks the server first how that one ended.
  const canPay = !holdUnknown && !rowSettled && (!holdEnded || unsure);

  const holdOver = useCallback(
    () => holdEndsAt !== null && clock.serverNow() >= holdEndsAt,
    [holdEndsAt],
  );

  // P8: the hold ends on the server clock; Pay turns into Start again.
  useEffect(() => {
    // Not while a wallet payment may have been taken: Try again finds out.
    if (holdEnded && !unsure) send({ type: 'holdExpired' });
  }, [holdEnded, unsure, send]);

  const openBrowser = useCallback(
    async (reference: string, url: string, paymentStartedAt: number) => {
      send({ type: 'opened', reference, paymentStartedAt });
      if (Platform.OS === 'android') {
        // The Custom Tab promise resolves 'opened' at once; coming back is the app turning active.
        appSub.current?.remove();
        appSub.current = AppState.addEventListener('change', (s) => {
          if (s !== 'active') return;
          appSub.current?.remove();
          appSub.current = null;
          send({ type: 'returned', now: clock.serverNow() });
        });
      }
      try {
        const res = await openCheckout(url);
        if (Platform.OS !== 'android' && res.type !== WebBrowser.WebBrowserResultType.OPENED) {
          send({ type: 'returned', now: clock.serverNow() });
        }
      } catch {
        // Nothing opened, but a payment was started: check it rather than leave Pay stuck.
        appSub.current?.remove();
        appSub.current = null;
        send({ type: 'returned', now: clock.serverNow() });
      }
    },
    [send],
  );

  /** One verify; its Paystack status feeds the Review warning (V4). Unknown on any failure. */
  const verifyOnce = useCallback(
    async (
      reference: string,
    ): Promise<{
      verdict: PayVerdict;
      definitive: boolean;
      provider: string | null;
      held: ChargeHeld | null;
      unsaid: boolean;
    }> => {
      const v = await verifyPayment(api, reference);
      if (!v.ok)
        return { verdict: 'unknown', definitive: false, provider: null, held: null, unsaid: true };
      const provider = v.value.provider_status ?? null;
      const verdict = fromVerified(v.value);
      const now = chargeHeld(verdict, provider);
      if (alive()) setHeld(now);
      return {
        verdict,
        definitive: isDefinitiveFailure(v.value),
        provider,
        held: now,
        unsaid: cantSay(v.value),
      };
    },
    [alive],
  );

  const recordStart = useCallback(
    async (to: string, gen: number): Promise<CheckoutEntry> => {
      const onDisk = await checkoutStore.get(userId, kind, bookingId).catch(() => null);
      if (onDisk !== null) {
        await checkoutStore.markStarted(userId, kind, bookingId, gen).catch(() => undefined);
        return { ...onDisk, paymentEverStarted: true };
      }
      const minimal: CheckoutEntry = {
        userId,
        kind,
        bookingId,
        listingId: '',
        title: title ?? '',
        createdAt: createdAt ?? new Date(clock.serverNow()).toISOString(),
        total: total ?? 0,
        pricing: null,
        summary: {},
        guestEmail: to,
        payment: null,
        paymentEverStarted: true,
      };
      await checkoutStore.put(minimal, gen).catch(() => undefined);
      return minimal;
    },
    [userId, kind, bookingId, title, total, createdAt],
  );

  /**
   * A failed initialise (P14, W1). 409 `already_paid` is never retried: the booking row is
   * reloaded (a paid row is Done) and check-status names the paid reference for Checking.
   */
  const startFailed = useCallback(
    async (e: ApiError) => {
      const words = startErrorWords(e);
      const action = startErrorAction(e);
      if (action !== 'paid') {
        send({ type: 'startFailed', words, action });
        return;
      }
      void qc.invalidateQueries({ queryKey: customerKeys.booking(userId, kind, bookingId) });
      const c = await checkPayment(api, kind, bookingId);
      if (!alive()) return;
      if (c.ok && c.value.hasPaid) {
        send({
          type: 'paid',
          reference: c.value.payment.reference,
          paymentStartedAt: Date.parse(c.value.payment.created_at),
          now: clock.serverNow(),
        });
        return;
      }
      send({ type: 'startFailed', words, action });
    },
    [send, qc, userId, kind, bookingId, alive],
  );

  const initialize = useCallback(async () => {
    if (holdOver()) {
      send({ type: 'startFailed', words: HOLD_ENDED_WORDS, action: 'startAgain' });
      send({ type: 'holdExpired' });
      return;
    }
    const to = email;
    if (to === null || to === '') {
      send({ type: 'startFailed', words: START_FAILED_WORDS, action: 'tryAgain' });
      return;
    }
    // R8: the booking is on disk, marked started, before initialise is sent: its answer may be
    // lost while a payment exists. With no cached entry, a minimal one is written from the row.
    // A sign-out wipe during this work drops its writes (B1).
    const gen = checkoutStore.generation();
    sawPayment.current = true;
    setSawPay(true);
    const startedEntry = await recordStart(to, gen);
    entryRef.current = startedEntry;
    if (alive()) setEntry(startedEntry);
    if (!alive()) return;
    // Sent once: the client never re-sends it, and a lost answer is settled by check-status.
    const r = await initializePayment(api, kind, bookingId, to);
    if (!r.ok) {
      await startFailed(r.error);
      return;
    }
    const { reference, payment_url } = r.value.payment;
    const startedAt = clock.serverNow();
    const payment = { reference, paymentUrl: payment_url, startedAt };
    // P5: on disk before the browser opens. A failed write still opens: the server has the
    // reference, and check-status reuses it on the next Pay.
    await checkoutStore.setPayment(userId, kind, bookingId, payment, gen).catch(() => undefined);
    entryRef.current = { ...startedEntry, payment };
    if (!alive()) return;
    setEntry(entryRef.current);
    // B3: only Paystack's own pages open. The reference is kept; check-status settles it.
    if (!isPaymentUrl(payment_url)) {
      send({ type: 'startFailed', words: START_FAILED_WORDS, action: 'tryAgain' });
      return;
    }
    await openBrowser(reference, payment_url, startedAt);
  }, [
    holdOver,
    email,
    send,
    kind,
    bookingId,
    userId,
    openBrowser,
    alive,
    recordStart,
    startFailed,
  ]);

  /**
   * V3: a pending reference under 30 min old with no URL here. Initialise, signed in and without
   * `email`, hands back that same checkout when web can reuse it; anything else is never opened
   * (pendingElsewhere). The reference is on disk before the browser opens (P5).
   */
  const reuse = useCallback(
    async (reference: string, paymentStartedAt: number) => {
      const gen = checkoutStore.generation();
      const startedEntry = await recordStart(email ?? '', gen);
      entryRef.current = startedEntry;
      if (!alive()) return;
      setEntry(startedEntry);
      const r = await initializePayment(api, kind, bookingId);
      if (!alive()) return;
      if (!r.ok) {
        const action = startErrorAction(r.error);
        if (action === 'paid' || action === 'startAgain') await startFailed(r.error);
        else send({ type: 'pendingElsewhere' });
        return;
      }
      const url = r.value.payment.payment_url;
      if (!acceptReuse(r.value, reference) || !isPaymentUrl(url)) {
        send({ type: 'pendingElsewhere' });
        return;
      }
      const startedAt = Number.isFinite(paymentStartedAt) ? paymentStartedAt : clock.serverNow();
      const payment = { reference, paymentUrl: url, startedAt };
      await checkoutStore.setPayment(userId, kind, bookingId, payment, gen).catch(() => undefined);
      entryRef.current = { ...startedEntry, payment };
      if (!alive()) return;
      setEntry(entryRef.current);
      await openBrowser(reference, url, startedAt);
    },
    [recordStart, email, alive, kind, bookingId, startFailed, send, userId, openBrowser],
  );

  /** In `starting`: check-status, then the pay plan (P4, P26). Never initialises on doubt. */
  const start = useCallback(async () => {
    // A wallet payment sent before they left and came back: its answer comes first.
    await walletTries.settled(tryKey);
    if (!alive()) return;
    const c = await checkPayment(api, kind, bookingId);
    if (!alive()) return;
    if (!c.ok) {
      send({
        type: 'startFailed',
        words: startErrorWords(c.error),
        action: startErrorAction(c.error),
      });
      return;
    }
    const check = c.value;
    const stored = await checkoutStore
      .get(userId, kind, bookingId)
      .then((e) => e?.payment ?? null)
      .catch(() => null);
    if (!alive()) return;
    const plan = planPay(check, stored, clock.serverNow());
    if (plan.do !== 'initialize') {
      sawPayment.current = true;
      setSawPay(true);
    }
    switch (plan.do) {
      case 'check': {
        // Theirs from the wallet, after a lost answer: verify finishes one that isn't confirmed.
        const wallet = check.hasPaid && check.payment.provider === 'wallet';
        if (check.hasPaid) walletTries.clear(tryKey);
        setFromWallet(wallet);
        send({
          type: 'paid',
          reference: plan.reference,
          paymentStartedAt: plan.paymentStartedAt,
          now: clock.serverNow(),
          ...(wallet ? { first: 'verify' } : {}),
        });
        return;
      }
      case 'open':
        await openBrowser(plan.reference, plan.url, plan.paymentStartedAt);
        return;
      case 'initialize':
        await initialize();
        return;
      case 'reuse':
        await reuse(plan.reference, plan.paymentStartedAt);
        return;
      case 'verifyPending': {
        // P26, V2: a reference 30 min old or more (or of unknown age) with no URL here.
        const v = await verifyOnce(plan.reference);
        if (!alive()) return;
        const createdAtIso = 'payment' in check ? check.payment.created_at : '';
        const next = afterPendingVerify(
          v.verdict,
          v.provider,
          createdAtIso,
          clock.serverNow(),
          v.unsaid,
        );
        if (next === 'done') {
          send({
            type: 'paid',
            reference: plan.reference,
            paymentStartedAt: Date.parse(createdAtIso),
            now: clock.serverNow(),
          });
        } else if (next === 'wait') send({ type: 'pendingElsewhere' });
        else await initialize();
        return;
      }
    }
  }, [kind, bookingId, userId, send, openBrowser, initialize, alive, reuse, verifyOnce, tryKey]);

  /** In `starting`, with the wallet. Asks for a payment that already exists before taking money. */
  const startWallet = useCallback(
    async (shown: number) => {
      const lookAgain = (words: string) => {
        if (!alive()) return;
        setNotice(words);
        send({ type: 'lookAgain' });
        void qc.invalidateQueries({ queryKey: customerKeys.money(userId) });
        void qc.invalidateQueries({ queryKey: customerKeys.booking(userId, kind, bookingId) });
        void qc.invalidateQueries({ queryKey: checkoutKeys.serviceCharge(kind) });
      };
      const cantTell = () => {
        send({
          type: 'startFailed',
          words: walletTries.isUnclear(tryKey) ? NOT_SURE : NOT_TAKEN,
          action: 'tryAgain',
        });
      };
      await walletTries.settled(tryKey);
      if (!alive()) return;
      const c = await checkPayment(api, kind, bookingId);
      if (!alive()) return;
      if (!c.ok) {
        cantTell();
        return;
      }
      if (c.value.hasPaid) {
        const { payment } = c.value;
        walletTries.clear(tryKey);
        sawPayment.current = true;
        setSawPay(true);
        setFromWallet(payment.provider === 'wallet');
        send({
          type: 'paid',
          reference: payment.reference,
          paymentStartedAt: Date.parse(payment.created_at),
          now: clock.serverNow(),
          first: 'verify',
        });
        return;
      }
      if (c.value.hasPending) {
        sawPayment.current = true;
        setSawPay(true);
        const { reference, created_at: createdAtIso } = c.value.payment;
        const v = await verifyOnce(reference);
        if (!alive()) return;
        if (v.verdict === 'unknown') {
          cantTell();
          return;
        }
        if (v.verdict === 'paid') {
          setFromWallet(false);
          send({
            type: 'paid',
            reference,
            paymentStartedAt: Date.parse(createdAtIso),
            now: clock.serverNow(),
          });
          return;
        }
        if (v.held !== null) {
          lookAgain(v.held === 'taken' ? PAYMENT_TAKEN : STILL_CLEARING);
          return;
        }
        if (earlierUnclear(v.verdict, v.provider, createdAtIso, clock.serverNow())) {
          lookAgain(CANT_CHECK_EARLIER);
          return;
        }
      }
      if (holdOver() && !walletTries.isUnclear(tryKey)) {
        send({ type: 'lookAgain' });
        send({ type: 'holdExpired' });
        return;
      }
      // On disk as started before the money can move, as for a card (R8).
      const gen = checkoutStore.generation();
      sawPayment.current = true;
      setSawPay(true);
      const startedEntry = await recordStart(email ?? '', gen);
      entryRef.current = startedEntry;
      if (!alive()) return;
      setEntry(startedEntry);
      const { r, answer } = await walletTries.send(tryKey, () =>
        payFromWallet(api, kind, bookingId, shown),
      );
      if (answer.next === 'confirm') {
        const startedAt = clock.serverNow();
        const payment = { reference: answer.reference, paymentUrl: '', startedAt };
        // Kept so an app closed now still settles it at the next start.
        await checkoutStore
          .setPayment(userId, kind, bookingId, payment, gen)
          .catch(() => undefined);
        entryRef.current = { ...startedEntry, payment };
        if (!alive()) return;
        setEntry(entryRef.current);
        setFromWallet(true);
        send({
          type: 'paid',
          reference: answer.reference,
          paymentStartedAt: startedAt,
          now: startedAt,
          first: answer.finished ? 'status' : 'verify',
        });
        return;
      }
      if (!alive()) return;
      switch (answer.next) {
        case 'refunded':
          setFromWallet(true);
          send({ type: 'refunded', pending: answer.pending });
          return;
        case 'already_paid':
          setFromWallet(false);
          await startFailed({ kind: 'conflict', code: 'already_paid' });
          return;
        case 'look_again':
          if (!r.ok && 'code' in r.error && r.error.code === 'price_changed') setRepriced(true);
          lookAgain(answer.words);
          return;
        case 'stop':
          // Only the wallet was refused: the page still offers the card.
          if (answer.over) send({ type: 'startFailed', words: answer.words, action: 'startAgain' });
          else lookAgain(answer.words);
          return;
        case 'try_again':
          send({ type: 'startFailed', words: answer.words, action: 'tryAgain' });
      }
    },
    [
      alive,
      send,
      qc,
      userId,
      kind,
      bookingId,
      verifyOnce,
      holdOver,
      recordStart,
      email,
      startFailed,
      tryKey,
    ],
  );

  /** Pay, with the card or (`shown`) from the wallet. */
  const payWith = useCallback(
    (shown: number | null) => {
      if (!PAYABLE.has(current.current.step)) return;
      if (holdUnknown || rowSettled) return;
      setNotice(null);
      // After a lost wallet answer the server is asked first: the hold says nothing about the money.
      if (holdOver() && !walletTries.isUnclear(tryKey)) {
        send({ type: 'retry' });
        send({ type: 'holdExpired' });
        return;
      }
      send({ type: 'pay' });
      if (stepNow() !== 'starting') return;
      walletShown.current = shown;
      setUsedWallet(shown !== null);
      if (shown === null) {
        setFromWallet(false);
        void start();
      } else void startWallet(shown);
    },
    [holdUnknown, rowSettled, holdOver, send, stepNow, start, startWallet, tryKey],
  );

  const pay = useCallback(() => {
    payWith(null);
  }, [payWith]);

  const retry = useCallback(() => {
    send({ type: 'retry' });
  }, [send]);

  const checkAgain = useCallback(() => {
    const step = current.current.step;
    if (step === 'stillChecking' || step === 'unconfirmed') {
      send({ type: 'checkAgain', now: clock.serverNow() });
      return;
    }
    if (step === 'startError') {
      // The same request again, with what was used.
      payWith(walletShown.current);
      return;
    }
    if (step !== 'pendingElsewhere') return;
    if (holdOver()) {
      send({ type: 'retry' });
      send({ type: 'holdExpired' });
      return;
    }
    send({ type: 'checkAgain', now: clock.serverNow() });
    if (stepNow() === 'starting') void start();
  }, [send, stepNow, payWith, holdOver, start]);

  const leave = useCallback(() => {
    // Only a booking made on Select in this session, never paid for: its entry is read and has
    // no payment, ever, and its row reads unpaid. Opened from Bookings or a link, or before the
    // read lands, nothing is cancelled.
    if (
      !cancelsOnLeave(
        fromSelect,
        rowState,
        current.current.step,
        sawPayment.current,
        entryLoaded.current,
        entryRef.current,
      )
    ) {
      return;
    }
    // A2a: the server must also say there is no payment, paid or pending. Any doubt keeps it.
    // P7: best effort; a lost cancel is freed by the server's sweep. Runs after the screen goes.
    void (async () => {
      const c = await checkPayment(api, kind, bookingId);
      if (!c.ok || c.value.hasPaid || c.value.hasPending) return;
      await cancelBooking(api, kind, bookingId).catch(() => undefined);
      await checkoutStore.drop(userId, kind, bookingId);
    })().catch(() => undefined);
  }, [fromSelect, rowState, kind, bookingId, userId]);

  const cancelNow = useCallback(async (): Promise<ReviewCancel> => {
    const checks = () =>
      cancelsOnLeave(
        fromSelect,
        rowState,
        current.current.step,
        sawPayment.current,
        entryLoaded.current,
        entryRef.current,
      );
    if (!checks()) return 'paymentInProgress';
    // A2a, awaited this time: the server must say there is no payment, paid or pending.
    const c = await checkPayment(api, kind, bookingId);
    if (!c.ok) return 'notDone';
    if (c.value.hasPaid || c.value.hasPending) {
      // A payment exists: from now on leaving never cancels, and Review offers Not now.
      sawPayment.current = true;
      if (alive()) setSawPay(true);
      return 'paymentInProgress';
    }
    // Pay may have been tapped while check-status was out.
    if (!checks()) return 'paymentInProgress';
    const o = cancelOutcome(await cancelBooking(api, kind, bookingId));
    // A lost cancel may have landed: the row is re-read either way.
    void qc.invalidateQueries({ queryKey: customerKeys.booking(userId, kind, bookingId) });
    switch (o.kind) {
      case 'done':
        await checkoutStore.drop(userId, kind, bookingId).catch(() => undefined);
        void qc.invalidateQueries({ queryKey: customerKeys.bookings(userId) });
        refreshTrips(userId);
        return 'cancelled';
      case 'refused':
        return 'refused';
      case 'uncertain':
      case 'rateLimited':
      case 'signedOut':
        return 'notDone';
    }
  }, [fromSelect, rowState, kind, bookingId, userId, qc, alive]);

  // P6 (amended 4c.1 V1): verify once on entry, then status polls on the state's own schedule;
  // the first 2 s after verify answers.
  useEffect(() => {
    if (state.step !== 'checking') return;
    let on = true;
    const { reference } = state;
    if (state.verify) {
      void verifyOnce(reference).then((v) => {
        if (on) {
          send({
            type: 'verified',
            verdict: v.verdict,
            definitive: v.definitive,
            taken: v.held === 'taken',
            now: clock.serverNow(),
          });
        }
      });
      return () => {
        on = false;
      };
    }
    const timer = setTimeout(() => {
      void paymentState(api, reference).then((r) => {
        if (!on) return;
        // W4: a 503 `fetch_failed` is unknown, never failed; its Retry-After delays the next poll.
        const wait = !r.ok && r.error.kind === 'unavailable' ? r.error.retryAfterSec : undefined;
        send({
          type: 'verdict',
          verdict: r.ok ? fromPaymentState(r.value) : 'unknown',
          now: clock.serverNow(),
          ...(wait !== undefined ? { retryAfterMs: wait * 1000 } : {}),
        });
      });
    }, state.nextDelayMs);
    return () => {
      on = false;
      clearTimeout(timer);
    };
  }, [state, send, verifyOnce]);

  // A settled payment: bookings, this booking and the tickets reload. Paid drops the entry; a
  // failed one keeps it, payment cleared, for Try again (R8). Either only while the entry still
  // holds this reference (A4).
  useEffect(() => {
    if (state.step !== 'done' && state.step !== 'failed' && state.step !== 'refunded') return;
    if (state.step === 'refunded') {
      void checkoutStore.drop(userId, kind, bookingId).catch(() => undefined);
    } else if (state.step === 'done') {
      void checkoutStore.drop(userId, kind, bookingId, state.reference).catch(() => undefined);
    } else {
      const { reference } = state;
      void checkoutStore.clearPayment(userId, kind, bookingId, reference).catch(() => undefined);
      const e = entryRef.current;
      if (e !== null && (e.payment === null || e.payment.reference === reference)) {
        entryRef.current = { ...e, payment: null };
        setEntry(entryRef.current);
      }
    }
    void qc.invalidateQueries({ queryKey: customerKeys.bookings(userId) });
    refreshTrips(userId);
    void qc.invalidateQueries({ queryKey: customerKeys.booking(userId, kind, bookingId) });
    void qc.invalidateQueries({ queryKey: customerKeys.wallet(userId) });
    // Paid from the wallet, or sent back to it.
    void qc.invalidateQueries({ queryKey: customerKeys.money(userId) });
  }, [state, userId, kind, bookingId, qc]);

  const willCancelOnLeave = cancelsOnLeave(fromSelect, rowState, state.step, sawPay, loaded, entry);

  return {
    state,
    pay,
    payWithWallet: payWith,
    fromWallet,
    usedWallet,
    notice,
    repriced,
    retry,
    checkAgain,
    leave,
    cancelNow,
    willCancelOnLeave,
    holdEndsAt,
    canPay,
    providerPending: held !== null,
    taken: held === 'taken',
    unsure,
    entry,
  };
}
