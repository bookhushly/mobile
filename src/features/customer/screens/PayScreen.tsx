import { useQueryClient } from '@tanstack/react-query';
import { useNavigation } from 'expo-router';
import { ReceiptText } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { BackHandler } from 'react-native';

import { rowPayState, type FlowState } from '@/features/customer/domain/checkout/paymentFlow';
import type { StartErrorAction } from '@/features/customer/domain/checkout/paymentStatus';
import { firstNameOf } from '@/features/customer/domain/bookingMoment';
import {
  helloWords,
  noticeWords,
  payWords,
  ticketStub,
  type PayWordsState,
} from '@/features/customer/domain/checkout/payWords';
import { inWallet } from '@/features/customer/domain/checkout/walletChoice';
import { isOnline } from '@/features/customer/domain/joinLink';
import { stayRefund } from '@/features/customer/domain/refundPolicy';
import { eventRefund, isOnlinePlace } from '@/features/customer/domain/eventPage';
import { useListing } from '@/features/customer/hooks/useListing';
import { useProfile } from '@/features/customer/hooks/useProfile';
import { useServerMinute } from '@/features/customer/hooks/useServerNow';
import { useSignInPrompt } from '@/features/customer/hooks/useSignInPrompt';
import {
  chargeEstimate,
  payableTotal,
  priceLines,
  reviewSummary,
  startAgainTarget,
  type BookingRow,
  type StartAgain,
} from '@/features/customer/domain/checkout/reviewText';
import { customerKeys } from '@/features/customer/hooks/customerKeys';
import { useBooking } from '@/features/customer/hooks/useBooking';
import { useServiceCharge } from '@/features/customer/hooks/useCheckoutData';
import { sentNotice } from '@/features/customer/hooks/sentNotice';
import { useEarlierPayment } from '@/features/customer/hooks/useEarlierPayment';
import { usePayment, type ReviewCancel, type PayKind } from '@/features/customer/hooks/usePayment';
import { useWalletWay } from '@/features/customer/hooks/useWalletWay';
import { checkoutStore } from '@/features/customer/offline/checkoutStore';
import { NoticeScreen } from '@/features/customer/screens/NoticeScreen';
import { goingLine, goingTickets } from '@/features/customer/domain/checkout/goingWords';
import { webListingUrl } from '@/features/customer/domain/discover';
import { shareListing } from '@/features/customer/ui/ListingActions';
import { openMaps } from '@/features/customer/ui/links';
import { EventDone } from '@/features/customer/ui/checkout/EventDone';
import { BookedDone } from '@/features/customer/ui/checkout/BookedDone';
import type { CrossSellItem } from '@/features/customer/domain/trips/trips';
import { TripCrossSell } from '@/features/customer/ui/trips/TripCrossSell';
import { PayCancel, PayFooter, PayReview } from '@/features/customer/ui/checkout/PayReview';
import { PayMethod } from '@/features/customer/ui/checkout/PayMethod';
import { PayPage, type PayAbout } from '@/features/customer/ui/checkout/PayPage';
import { PaySheet } from '@/features/customer/ui/checkout/PaySheet';
import { PayStateFooter } from '@/features/customer/ui/checkout/PayStates';
import { CHECKOUT_PAYMENTS_ENABLED } from '@/shared/config/features';
import { daysBetween, lagosClock12 } from '@/shared/lib/lagosDay';
import { Button, ErrorState, formatNaira, Skeleton, SkeletonRows, Text } from '@/shared/ui';

type Props = {
  /** Null when the route params are off-shape. */
  booking: { kind: PayKind; id: string } | null;
  /** `?free=1`: a free event registered on Select; Done directly (P1). */
  free: boolean;
  /** `?from=select`: reached straight from Select in this session; only then may leaving cancel (A2a). */
  fromSelect: boolean;
  userId: string;
  /** Signed out for certain (not still restoring a session): paying needs an account. */
  signedOut?: boolean;
  /** The signed-in email: the receipt address when no checkout entry is cached. */
  email: string;
  onBack: () => void;
  onBookings: () => void;
  onStartAgain: (to: StartAgain | null) => void;
  onViewTickets: (bookingId: string) => void;
  onViewBooking: (kind: PayKind, bookingId: string) => void;
  onDone: () => void;
  /** Nora, from a payment that went wrong or is taking long. */
  onHelp: () => void;
  /** Add money for this booking, then come back here to pay. */
  onAddMoney: () => void;
  /** Their wallet, after money went back to it. */
  onWallet: () => void;
  /** The trip suggestions after a booking: book another kind, or open or plan a trip. */
  onCrossSell: (item: CrossSellItem) => void;
  onTrip: (tripId: string | null) => void;
};

/**
 * The button beside a start error (P14, W1). Try again and Check again both re-run Pay, which asks
 * check-status first; an already-paid booking and a refusal have none.
 */
function startErrorButton(
  action: StartErrorAction,
  startAgain: () => void,
  checkAgain: () => void,
): { label: string; onPress: () => void } | null {
  switch (action) {
    case 'startAgain':
      return { label: 'Start again', onPress: startAgain };
    case 'tryAgain':
      return { label: 'Try again', onPress: checkAgain };
    case 'checkAgain':
      return { label: 'Check again', onPress: checkAgain };
    case 'paid':
    case null:
      return null;
  }
}

/** Why Cancel booking didn't cancel (G1). Never a refusal for a lost answer. */
const CANCEL_WORDS: Record<Exclude<ReviewCancel, 'cancelled'>, string> = {
  paymentInProgress: 'This booking has a payment in progress, so it wasn’t cancelled.',
  refused: 'This booking can’t be cancelled now.',
  notDone: 'Couldn’t cancel — check your connection and try again',
};

/** G5: web's free route can answer before the tickets exist. */
const TICKETS_PREPARING = 'Your tickets are being prepared — they’ll appear in Bookings shortly';
const TICKETS_RECHECK_MS = 5000;
/** Longest the page under the heading waits for the wallet and the charge. */
const BODY_WAIT_MS = 2500;
/** About a stay's card, so the page doesn't jump when it comes. */
const STAY_CARD = 272;

/** What the page says: a cancelled booking is never paid for (A2b). */
function shownState(step: FlowState['step'], cancelled: boolean): PayWordsState {
  // It says where the money went, which 'cancelled' can't.
  if (step === 'refunded') return step;
  if (cancelled) return 'cancelled';
  switch (step) {
    case 'checking':
    case 'failed':
    case 'unconfirmed':
    case 'stillChecking':
    case 'holdEnded':
    case 'pendingElsewhere':
    case 'startError':
      return step;
    case 'review':
    case 'starting':
    case 'inBrowser':
    case 'done':
      return 'review';
  }
}

/** The ticket's stub: which tickets and what each cost. */
function stubOf(
  row: BookingRow | null | undefined,
  extra: string | null,
  total: number | null,
  prices: readonly number[],
): { what: string | null; sub: string | null } {
  const stub =
    row != null && 'ticket_details' in row ? ticketStub(row.ticket_details, total ?? 0) : null;
  if (stub === null) return { what: extra, sub: null };
  return {
    what: stub.title,
    // Only a price the event really has: after a promo code the total no longer divides into one.
    sub:
      stub.each === null || !prices.includes(stub.each)
        ? stub.sub
        : `${formatNaira(stub.each)} each`,
  };
}

/** Leaving is blocked: a payment is being started or checked (P6). */
const BUSY: ReadonlySet<FlowState['step']> = new Set(['starting', 'inBrowser', 'checking']);

// Spec P1, P22: Review → Checking → Done as one screen over one payment state machine.
export function PayScreen(props: Props) {
  if (props.booking === null) {
    return (
      <NoticeScreen
        title="Payment"
        icon={ReceiptText}
        heading="Booking not found"
        onBack={props.onBack}
      />
    );
  }
  if (props.signedOut === true) return <SignedOutPay onBack={props.onBack} />;
  return <Pay {...props} booking={props.booking} />;
}

// A deep link can reach /pay without a session: ask for one, and keep a way to ask again.
function SignedOutPay({ onBack }: { onBack: () => void }) {
  const ask = useSignInPrompt((s) => s.ask);
  useEffect(() => {
    ask('book');
  }, [ask]);
  return (
    <NoticeScreen
      title="Payment"
      icon={ReceiptText}
      heading="Sign in to pay"
      message="Your booking is in your account. Sign in to review and pay."
      onBack={onBack}
      action={{
        label: 'Sign in',
        onPress: () => {
          ask('book');
        },
      }}
    />
  );
}

function Pay({
  booking: { kind, id },
  free,
  fromSelect,
  userId,
  email,
  onBack,
  onBookings,
  onStartAgain,
  onViewTickets,
  onViewBooking,
  onDone,
  onHelp,
  onAddMoney,
  onWallet,
  onCrossSell,
  onTrip,
}: Props & { booking: { kind: PayKind; id: string } }) {
  const qc = useQueryClient();
  const navigation = useNavigation();
  const b = useBooking(userId, kind, id);
  const row = b.row;
  const pre = reviewSummary(kind, null, row, b.today);
  // A2: the row is server truth. Paid is Done; cancelled never pays; only unpaid may cancel.
  const rowState = rowPayState(kind, row);
  const p = usePayment(userId, kind, id, {
    createdAt: row?.created_at ?? null,
    email: email === '' ? null : email,
    title: pre.title,
    ...(typeof row?.total_amount === 'number' ? { total: row.total_amount } : {}),
    rowState,
    fromSelect,
  });
  const { leave } = p;
  const chargeQ = useServiceCharge(kind);
  const { profile } = useProfile(userId);
  // What comes back if they cancel, from the event's own policy: the server's quote only answers
  // for a paid booking.
  const eventId = row != null && 'listing' in row ? (row.listing?.id ?? null) : null;
  const event = useListing('event', eventId).data;
  const minute = useServerMinute();
  // The policy they booked under, kept on the booking; the event's own may have changed since.
  const booked = row != null && 'listing' in row ? row.refund_policy : undefined;
  const refund =
    row != null && 'check_in_date' in row && kind !== 'event'
      ? stayRefund(
          {
            kind,
            policy: row.refund_policy,
            checkIn: row.check_in_date,
            checkInTime: row.booked_check_in_time,
            nights: daysBetween(row.check_in_date, row.check_out_date),
          },
          minute,
        )
      : event == null
        ? null
        : eventRefund(booked === undefined ? event.refund_policy : booked, event, minute);
  const step = p.state.step;
  // Free events land here registered (web /free writes 'completed'). `?free=1` is only a hint:
  // Done waits for the row to say paid, and anything else is reviewed like any booking. A row
  // that already reads paid (paid elsewhere, or settled meanwhile) is Done the same way (A2b).
  const isEvent = kind === 'event';
  const freeEvent = free && isEvent;
  const rowPaid = rowState === 'paid';
  /** Cancel booking is running or ran: the removal that follows must not cancel again. */
  const left = useRef(false);
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);
  // G4: a row that reads paid is Done at once, with its buttons and Back, even mid-Checking.
  const busy = BUSY.has(step) && !rowPaid;

  // P7: back, swipe or close from Review cancels an unpaid hold (the hook skips it once a
  // payment started). Nothing leaves while a payment is being started or checked.
  useEffect(
    () =>
      navigation.addListener('beforeRemove', (e) => {
        if (busy) {
          e.preventDefault();
          return;
        }
        // A free registration is never cancelled from here, loaded or not.
        if (freeEvent || left.current) return;
        leave();
      }),
    [navigation, busy, freeEvent, leave],
  );

  useEffect(() => {
    if (!busy) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => {
      sub.remove();
    };
  }, [busy]);

  // G5: an event Done whose booking has no tickets yet is read again once, 5 s later.
  const done = step === 'done' || rowPaid;
  const noTicketsYet =
    kind === 'event' &&
    row != null &&
    'tickets' in row &&
    (row.tickets === null || row.tickets.length === 0);
  const ticketsPreparing = done && noTicketsYet;
  const refetchRow = useRef(b.refetch);
  useEffect(() => {
    refetchRow.current = b.refetch;
  });
  const rechecked = useRef(false);
  useEffect(() => {
    if (!ticketsPreparing || rechecked.current) return;
    const t = setTimeout(() => {
      rechecked.current = true;
      void refetchRow.current();
    }, TICKETS_RECHECK_MS);
    return () => {
      clearTimeout(t);
    };
  }, [ticketsPreparing]);

  // A paid row (a free registration included) has no payment left to settle: drop its entry (or
  // Bookings reads it as being checked, P21) and reload bookings and tickets (P20).
  useEffect(() => {
    if (!rowPaid) return;
    void checkoutStore.drop(userId, kind, id).catch(() => undefined);
    void qc.invalidateQueries({ queryKey: customerKeys.bookings(userId) });
    void qc.invalidateQueries({ queryKey: customerKeys.booking(userId, kind, id) });
    void qc.invalidateQueries({ queryKey: customerKeys.wallet(userId) });
  }, [rowPaid, userId, kind, id, qc]);

  // Once the price has moved, what this phone kept is out of date.
  const entry = p.repriced && p.entry !== null ? { ...p.entry, pricing: null } : p.entry;
  const summary = reviewSummary(kind, entry, row, b.today);
  const guestEmail = entry?.guestEmail ?? email;
  const rowTotal = typeof row?.total_amount === 'number' ? row.total_amount : null;
  const total = p.repriced ? (rowTotal ?? entry?.total ?? null) : (entry?.total ?? rowTotal);
  const charge = total === null ? null : chargeEstimate(total, chargeQ.data ?? null);
  const firstName = firstNameOf(profile?.name);
  // Not until the whole price is known: the wallet pays exactly what is on the screen.
  const way = useWalletWay(
    userId,
    { type: kind, id },
    {
      total:
        CHECKOUT_PAYMENTS_ENABLED && !done && total !== null && chargeQ.data !== undefined
          ? payableTotal(total, charge)
          : null,
      name: firstName,
      clearing: p.providerPending,
      taken: p.taken,
      unsure: p.unsure,
    },
  );
  // "Pay with" arriving late would push the page down under their thumb: what is under the heading
  // comes in at once, the first time only.
  const [bodyReady, setBodyReady] = useState(false);
  // Offline (paused) or retrying after a failure: the page says why Pay is waiting.
  const chargeChecking =
    chargeQ.fetchStatus === 'paused' || (chargeQ.isPending && chargeQ.failureCount > 0);
  // A copy from the bookings list comes first, and it has no terms.
  const termsUnread =
    !isEvent && (row == null || !('check_in_date' in row) || row.refund_policy === undefined);
  const bodyWaits =
    // The booking has the terms: what comes back if they cancel.
    (termsUnread && !b.error) ||
    (CHECKOUT_PAYMENTS_ENABLED && !chargeChecking && (!way.settled || chargeQ.isPending));
  const priced = total !== null;
  if (!bodyReady && priced && !bodyWaits) setBodyReady(true);
  useEffect(() => {
    if (bodyReady || !priced) return;
    const t = setTimeout(() => {
      setBodyReady(true);
    }, BODY_WAIT_MS);
    return () => {
      clearTimeout(t);
    };
  }, [bodyReady, priced]);
  const earlier = useEarlierPayment(userId, kind, id, () => {
    void b.refetch();
  });
  const startAgain = () =>
    void earlier.ask(() => {
      onStartAgain(startAgainTarget(kind, entry, row));
    });

  if (done && isEvent) {
    const l = row != null && 'listing' in row ? row.listing : null;
    const place = l?.location?.trim() ?? '';
    return (
      <EventDone
        firstName={firstNameOf(profile?.name)}
        title={summary.title}
        line={goingLine(summary.title, l, minute)}
        image={summary.image}
        tickets={
          row != null && 'ticket_details' in row
            ? goingTickets(row.tickets, row.ticket_details)
            : []
        }
        note={ticketsPreparing ? TICKETS_PREPARING : null}
        email={guestEmail}
        onView={() => {
          onViewTickets(id);
        }}
        onDone={onDone}
        onShare={
          l === null
            ? null
            : () => {
                shareListing(summary.title, webListingUrl('event', l.id));
              }
        }
        onDirections={
          place === '' || isOnlinePlace(place) || isOnline(l?.is_online)
            ? null
            : () => {
                openMaps(place);
              }
        }
      />
    );
  }
  if (done) {
    return (
      <BookedDone
        title={summary.title}
        when={summary.when}
        email={guestEmail}
        onView={() => {
          onViewBooking(kind, id);
        }}
        onDone={onDone}
        extra={
          <TripCrossSell userId={userId} justBooked={kind} onBook={onCrossSell} onTrip={onTrip} />
        }
      />
    );
  }
  const shown = shownState(step, rowState === 'cancelled' && !busy);
  const settled = shown !== 'review' && shown !== 'startError';
  if (!settled && (total === null || (freeEvent && row === undefined))) {
    if (row === null) {
      return (
        <NoticeScreen
          title="Payment"
          icon={ReceiptText}
          heading="Booking not found"
          onBack={onBack}
        />
      );
    }
    return (
      <PayPage
        about={isEvent ? { event: true, ticket: null } : { event: false, stay: null }}
        testID="pay-loading"
        onBack={onBack}
        footer={null}
      >
        {b.error ? (
          <ErrorState
            title="Couldn’t load this booking"
            message="Check your connection and try again."
            onRetry={() => {
              void b.refetch();
            }}
          />
        ) : (
          <>
            {isEvent ? null : <Skeleton height={STAY_CARD} radius="r4" />}
            <SkeletonRows count={isEvent ? 4 : 2} />
          </>
        )}
      </PayPage>
    );
  }

  const known = summary.title !== '';
  const about: PayAbout = isEvent
    ? {
        event: true,
        ticket: known
          ? {
              title: summary.title,
              when: summary.when,
              place: summary.place,
              image: summary.image,
              ...stubOf(row, summary.extra, total, [
                ...(event?.ticket_packages ?? []).map((t) => t.price),
                ...(typeof event?.price === 'number' ? [event.price] : []),
              ]),
              total,
            }
          : null,
      }
    : {
        event: false,
        stay: known
          ? {
              title: summary.title,
              image: summary.image,
              stay: summary.stay,
              // The same amount as on Pay, so not before the service charge is known.
              total:
                total === null
                  ? null
                  : !chargeQ.isPending
                    ? payableTotal(total, charge)
                    : settled
                      ? null
                      : undefined,
              withoutCharge: chargeQ.isError,
            }
          : null,
      };
  const failure = p.state.step === 'startError' ? p.state : null;
  // Unless the server has just said it is paid.
  const clearing = p.providerPending && failure?.action !== 'paid';
  // They added money for this, and it was let go before they could pay.
  const unpaidRow = row != null && row.payment_status === 'pending';
  const letGo =
    way.credited !== null && (shown === 'holdEnded' || (shown === 'cancelled' && unpaidRow));
  const hello = way.step?.hello ?? null;
  const said = payWords(shown, {
    event: isEvent,
    firstName,
    clearing,
    taken: clearing && p.taken,
    wallet: p.fromWallet,
    pending: p.state.step === 'refunded' && p.state.pending,
    ...(failure === null
      ? {}
      : { start: { words: failure.words, again: failure.action === 'tryAgain' && !p.usedWallet } }),
  });
  const words =
    earlier.held !== null
      ? noticeWords(earlier.held)
      : letGo && way.credited !== null
        ? helloWords(
            inWallet(way.credited, firstName),
            'This booking’s hold has ended, so nothing was paid.',
          )
        : shown !== 'review'
          ? said
          : p.notice !== null
            ? noticeWords(p.notice)
            : hello !== null && !way.updating
              ? helloWords(hello.title, hello.line)
              : said;
  const sheet = <PaySheet words={words} working={shown === 'checking'} onHelp={onHelp} />;

  if (shown !== 'review' && shown !== 'startError')
    return (
      <PayPage
        about={about}
        testID={`pay-${shown}`}
        onBack={shown === 'checking' ? null : onBack}
        footer={
          shown === 'checking' ? null : (
            <PayStateFooter
              state={letGo ? 'holdEnded' : shown}
              clearing={clearing}
              onTryAgain={p.retry}
              onCheckAgain={p.checkAgain}
              onBookings={onBookings}
              onStartAgain={startAgain}
              startAgain={{ checking: earlier.checking, held: earlier.held !== null }}
              onWallet={p.fromWallet ? onWallet : null}
            />
          )
        }
      >
        {sheet}
      </PayPage>
    );

  // Never here: the loading page above covers it.
  if (total === null) return null;
  // P7: only a booking leaving would cancel is offered it. G1: the checks and the cancel run
  // here; back and swipe stay silent.
  const cancel =
    p.willCancelOnLeave || cancelling ? (
      <PayCancel
        cancelling={cancelling}
        error={cancelError}
        disabled={busy}
        onCancel={() => {
          if (cancelling) return;
          left.current = true;
          setCancelling(true);
          setCancelError(null);
          void p.cancelNow().then((r) => {
            setCancelling(false);
            if (r === 'cancelled') {
              sentNotice.note(userId, 'Booking cancelled');
              onBookings();
              return;
            }
            left.current = false;
            setCancelError(CANCEL_WORDS[r]);
          });
        }}
      />
    ) : cancelError === null ? null : (
      <Text variant="bodySm" accessibilityLiveRegion="polite" testID="pay-cancel-error">
        {cancelError}
      </Text>
    );
  if (failure !== null) {
    const again = startErrorButton(
      // Both ask again first; while money may be on its way, only one of them says so.
      clearing && failure.action === 'tryAgain' ? 'checkAgain' : failure.action,
      startAgain,
      p.checkAgain,
    ) ?? {
      label: 'Go to Bookings',
      onPress: onBookings,
    };
    return (
      <PayPage
        about={about}
        testID="pay-start-error"
        onBack={onBack}
        footer={<Button {...again} loading={earlier.checking} disabled={cancelling} />}
      >
        {sheet}
        {cancel}
      </PayPage>
    );
  }
  return (
    <PayPage
      about={about}
      testID="pay-review"
      onBack={busy ? null : onBack}
      footer={
        <PayFooter
          payable={chargeQ.isPending ? null : payableTotal(total, charge)}
          starting={busy || way.updating}
          // The label must carry the charge: Pay waits for the estimate (or its failure).
          canPay={p.canPay && !chargeQ.isPending && !cancelling && bodyReady}
          payInApp={CHECKOUT_PAYMENTS_ENABLED}
          wallet={way.step}
          onPay={() => {
            if (way.step?.action === 'pay') p.payWithWallet(payableTotal(total, charge));
            else p.pay();
          }}
          onAdd={() => {
            way.add();
            onAddMoney();
          }}
        />
      }
    >
      {sheet}
      {!bodyReady ? (
        <SkeletonRows count={3} />
      ) : (
        <>
          <PayMethod way={way} disabled={busy || cancelling} />
          <PayReview
            event={isEvent}
            email={guestEmail}
            price={priceLines(kind, entry?.pricing ?? null)}
            total={total}
            charge={charge}
            chargeUnknown={chargeQ.isError}
            chargeChecking={chargeQ.isPending}
            // Nothing said about refunds must never look like nothing to say.
            termsUnread={termsUnread}
            onReadTerms={() => {
              void b.refetch();
            }}
            refund={refund}
            // Events have no hold (P8), whatever the hook says.
            holdUntil={
              isEvent || p.holdEndsAt === null
                ? null
                : lagosClock12(new Date(p.holdEndsAt).toISOString())
            }
            // The heading has just said the same.
            clearing={p.providerPending && !(p.taken && p.notice !== null)}
            taken={p.taken}
          />
          {cancel}
        </>
      )}
    </PayPage>
  );
}
