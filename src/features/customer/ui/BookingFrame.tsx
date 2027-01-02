import { useIsFocused } from 'expo-router';
import { ArrowLeft } from 'lucide-react-native';
import { useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { RefreshControl, View } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import { holdEndsAt } from '@/features/customer/domain/checkout/paymentFlow';
import { PAYMENT_TAKEN } from '@/features/customer/domain/checkout/walletPay';
import { statusLine } from '@/features/customer/domain/bookingMoment';
import { paymentNow, type PaymentNow } from '@/features/customer/hooks/paymentNow';
import { useServerMinute, useServerNow } from '@/features/customer/hooks/useServerNow';
import { type MoneyBack } from '@/features/customer/domain/moneyBack';
import { kindWord, type BookingKind, type MyBooking } from '@/features/customer/domain/myBookings';
import { checkoutStore } from '@/features/customer/offline/checkoutStore';
import { HIDDEN_LINE } from '@/features/customer/ui/BookingRow';
import { BookingCover, COVER_HEIGHT, COVER_OVERLAP } from '@/features/customer/ui/BookingCover';
import { BookingStatus } from '@/features/customer/ui/BookingStatus';
import { openWeb, WEB_DASHBOARD } from '@/features/customer/ui/links';
import { CHECKOUT_PAYMENTS_ENABLED } from '@/shared/config/features';
import { lagosToday } from '@/shared/lib/lagosDay';
import { color, layout, space } from '@/shared/theme';
import {
  Banner,
  Header,
  IconButton,
  refreshColors,
  Screen,
  Skeleton,
  Text,
  useWide,
} from '@/shared/ui';

/** P21: where the pending banner's actions go (supplied by the route). */
export type PayHandlers = {
  /** Opens Review for this booking (`/pay/{kind}/{bookingId}`). */
  onPay: (kind: BookingKind, bookingId: string) => void;
  /** A stay past its hold: the listing, to book again. */
  onBookAgain: (kind: BookingKind, listingId: string) => void;
};

type Props = {
  /** Absent while loading or after a failed load. */
  booking?: MyBooking;
  /** The signed-in customer: a payment this device started shows as being checked (P21). */
  userId?: string;
  /** Pay now / Book again; absent → the pending banner hands off to the website. */
  pay?: PayHandlers;
  /** A saved (offline) copy: its pending flag may be stale, so never Pay now. */
  saved?: boolean;
  onBack: () => void;
  onRefresh?: () => Promise<unknown>;
  /** Under the name: the address or venue. */
  address?: string | null;
  /** What was refunded (said beside "Cancelled"). */
  back?: MoneyBack;
  /** The first read: the page's own shape, waiting. */
  loading?: boolean;
  /** Banners under the title (saved data, tickets being issued). */
  notice?: ReactNode;
  /** The primary action, pinned in the thumb zone. */
  footer?: ReactNode;
  /** The Manage booking section (spec E9), under the details. */
  manage?: ReactNode;
  children?: ReactNode;
};

/** Back's button and the space around it, under the status bar. */
const BACK_FOOT = space.s8 + space.s7;

/** The page's shape while it loads: the photo, the name, then the card. */
function LoadingPage() {
  const gutter = useWide() ? layout.tabletGutter : layout.phoneGutter;
  const insets = useContext(SafeAreaInsetsContext) ?? { top: 0 };
  return (
    <View
      testID="booking-loading"
      accessible
      accessibilityLabel="Loading"
      style={{ gap: space.s5 }}
    >
      <View
        style={{
          height: insets.top + COVER_HEIGHT - COVER_OVERLAP,
          marginHorizontal: -gutter,
          backgroundColor: color.wash,
        }}
      />
      <Skeleton width="70%" height={space.s8} />
      <Skeleton height={LOADING_CARD} radius="r4" />
    </View>
  );
}
const LOADING_CARD = 200;

// C12 shell shared by every kind (owner, 2026-12-26, Booking details A): the photo with Back and the
// status on it, the name (or the kind word, C4) and address, the pending-payment banner (C5), then
// the page's own card and sections.
export function BookingFrame({
  booking: b,
  userId = '',
  pay,
  saved = false,
  onBack,
  onRefresh,
  address = null,
  back: moneyBack = 'none',
  loading = false,
  notice,
  footer,
  manage,
  children,
}: Props) {
  const [refreshing, setRefreshing] = useState(false);
  const today = lagosToday(useServerMinute());
  // A photo that won't load leaves the page as if it had none, never a grey block.
  const [failed, setFailed] = useState<string | null>(null);
  const own = b?.imageUrl ?? null;
  const image = own === failed ? null : own;
  const photo = image !== null || loading;
  const place = b?.title === null ? HIDDEN_LINE : address;
  const back = <IconButton icon={ArrowLeft} accessibilityLabel="Back" onPress={onBack} />;
  const refresh =
    onRefresh === undefined
      ? undefined
      : () => {
          setRefreshing(true);
          void onRefresh().finally(() => {
            setRefreshing(false);
          });
        };
  return (
    <Screen
      scroll
      refreshControl={
        refresh === undefined ? undefined : (
          <RefreshControl refreshing={refreshing} onRefresh={refresh} {...refreshColors} />
        )
      }
      header={
        // Over the photo the button floats; without one it keeps the usual bar.
        !photo ? (
          <Header title="" left={back} />
        ) : (
          <View style={{ flexDirection: 'row' }}>{back}</View>
        )
      }
      footer={footer}
      overlayHeader={photo}
      // Where the status on the photo reaches Back: the bar turns white before Back can cover it.
      overlayUntil={COVER_HEIGHT - COVER_OVERLAP - BACK_FOOT}
    >
      {image === null ? null : (
        <BookingCover
          image={image}
          onFail={() => {
            setFailed(image);
          }}
        />
      )}
      {loading ? <LoadingPage /> : null}
      {b !== undefined ? (
        <View
          style={{ gap: space.s5, marginTop: image === null ? 0 : -(COVER_OVERLAP + space.s5) }}
        >
          <BookingStatus status={statusLine(b, today, moneyBack)} />
          <View>
            <Text variant="titleLg" accessibilityRole="header">
              {b.title ?? kindWord(b.kind)}
            </Text>
            {place === null ? null : (
              <Text variant="bodySm" tone="textSecondary">
                {place}
              </Text>
            )}
          </View>
        </View>
      ) : null}
      {b?.pending === true ? (
        <PendingBanner
          booking={b}
          userId={userId}
          pay={saved ? undefined : pay}
          onPaid={onRefresh}
        />
      ) : null}
      {notice}
      {children}
      {manage}
    </Screen>
  );
}

/**
 * Whether this device has a payment open for the booking (P5), re-read on focus and on each
 * refetch; null while the first read is under way.
 */
function useStoredPayment(userId: string, b: MyBooking): boolean | null {
  const focused = useIsFocused();
  const [stored, setStored] = useState<boolean | null>(userId === '' ? false : null);
  useEffect(() => {
    if (userId === '' || !focused) return;
    let live = true;
    checkoutStore
      .get(userId, b.kind, b.id)
      .then((e) => {
        if (live) setStored(e !== null && e.payment !== null);
      })
      .catch(() => {
        if (live) setStored(false);
      });
    return () => {
      live = false;
    };
    // `b` changes on every refetch, which is when a resumed payment may have settled.
  }, [userId, b, focused]);
  return stored;
}

// Spec P21, P8: a stored payment is being checked; else Pay now (events always, stays within
// the hold, on the server clock); else a stay past its hold can be booked again; else the web.
// A saved copy comes without `pay`: checking or the web, never Pay now.
function PendingBanner({
  booking: b,
  userId,
  pay,
  onPaid,
}: {
  booking: MyBooking;
  userId: string;
  pay: PayHandlers | undefined;
  /** The payment landed since this copy was read: read the booking again. */
  onPaid: (() => Promise<unknown>) | undefined;
}) {
  const stored = useStoredPayment(userId, b);
  // No flash of Pay now before a stored payment is found.
  if (stored === null) return null;
  if (stored) return <Banner tone="info" message="Checking your payment…" />;
  if (pay === undefined || !CHECKOUT_PAYMENTS_ENABLED) return <WebPayBanner />;
  if (b.kind === 'event') return <PayNowBanner booking={b} pay={pay} />;
  if (b.createdAt === null) return <WebPayBanner />;
  return (
    <StayPayBanner booking={b} userId={userId} createdAt={b.createdAt} pay={pay} onPaid={onPaid} />
  );
}

// Its own component: only a pending stay re-renders on the second tick.
function StayPayBanner({
  booking: b,
  userId,
  createdAt,
  pay,
  onPaid,
}: {
  booking: MyBooking;
  userId: string;
  createdAt: string;
  pay: PayHandlers;
  onPaid: (() => Promise<unknown>) | undefined;
}) {
  const now = useServerNow();
  const ends = holdEndsAt(b.kind, createdAt);
  if (ends !== null && now < ends) return <PayNowBanner booking={b} pay={pay} />;
  return <HoldEndedBanner booking={b} userId={userId} pay={pay} onPaid={onPaid} />;
}

const HELD_WORDS: Record<Exclude<PaymentNow, 'clear'>, string> = {
  paid: 'We’re still confirming a payment for this booking. Check again in a few minutes.',
  clearing: 'We’re still confirming a payment for this booking. Check again in a few minutes.',
  taken: PAYMENT_TAKEN,
  unknown: 'We couldn’t check for an earlier payment. Check your connection and try again.',
};

/**
 * A hold can end while a transfer is still clearing, so the row reading unpaid isn't enough to
 * send someone off to book, and pay for, the same stay twice: the server is asked first.
 */
function HoldEndedBanner({
  booking: b,
  userId,
  pay,
  onPaid,
}: {
  booking: MyBooking;
  userId: string;
  pay: PayHandlers;
  onPaid: (() => Promise<unknown>) | undefined;
}) {
  const [held, setHeld] = useState<Exclude<PaymentNow, 'clear'> | null>(null);
  const [checking, setChecking] = useState(false);
  const asking = useRef(false);
  // They may leave while the answer is on its way: nothing opens over the next screen.
  const focused = useIsFocused();
  const here = useRef(focused);
  useEffect(() => {
    here.current = focused;
    return () => {
      here.current = false;
    };
  }, [focused]);
  const listingId = b.listingId ?? null;
  const bookAgain = async (listing: string) => {
    if (asking.current) return;
    asking.current = true;
    setChecking(true);
    const now = await paymentNow(userId, b.kind, b.id).catch((): PaymentNow => 'unknown');
    asking.current = false;
    setChecking(false);
    setHeld(now === 'clear' ? null : now);
    if (now === 'paid') void onPaid?.();
    if (now === 'clear' && here.current) pay.onBookAgain(b.kind, listing);
  };
  if (checking) return <Banner tone="info" message="Checking for an earlier payment…" />;
  return (
    <Banner
      tone="neutral"
      message={held === null ? 'This hold has ended' : HELD_WORDS[held]}
      action={
        listingId === null
          ? undefined
          : {
              label: held === null ? 'Book again' : 'Check again',
              onPress: () => void bookAgain(listingId),
            }
      }
    />
  );
}

function PayNowBanner({ booking: b, pay }: { booking: MyBooking; pay: PayHandlers }) {
  return (
    <Banner
      tone="info"
      message="Finish paying to confirm this booking"
      action={{
        label: 'Pay now',
        onPress: () => {
          pay.onPay(b.kind, b.id);
        },
      }}
    />
  );
}

function WebPayBanner() {
  return (
    <Banner
      tone="info"
      message="Finish paying on bookhushly.com"
      action={{
        label: 'Pay on bookhushly.com',
        onPress: () => {
          openWeb(WEB_DASHBOARD);
        },
      }}
    />
  );
}
