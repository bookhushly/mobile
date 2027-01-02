import { useIsFocused } from 'expo-router';
import { ArrowLeft } from 'lucide-react-native';
import { useContext, useEffect, useState, type ReactNode } from 'react';
import { RefreshControl, View } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import { holdEndsAt } from '@/features/customer/domain/checkout/paymentFlow';
import { statusLine } from '@/features/customer/domain/bookingMoment';
import { useEarlierPayment } from '@/features/customer/hooks/useEarlierPayment';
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
import { untilOffline } from '@/shared/lib/untilOffline';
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
          void untilOffline(onRefresh()).finally(() => {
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

const CHECKING_PAYMENT = 'Checking your payment…';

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
  const checking = <Banner tone="info" message={CHECKING_PAYMENT} />;
  if (pay === undefined || !CHECKOUT_PAYMENTS_ENABLED) return stored ? checking : <WebPayBanner />;
  if (b.kind === 'event') return stored ? checking : <PayNowBanner booking={b} pay={pay} />;
  if (b.createdAt === null) return stored ? checking : <WebPayBanner />;
  return (
    <StayPayBanner
      booking={b}
      userId={userId}
      stored={stored}
      createdAt={b.createdAt}
      pay={pay}
      onPaid={onPaid}
    />
  );
}

// Its own component: only a pending stay re-renders on the second tick.
function StayPayBanner({
  booking: b,
  userId,
  stored,
  createdAt,
  pay,
  onPaid,
}: {
  booking: MyBooking;
  userId: string;
  /** This phone has a payment open for it. */
  stored: boolean;
  createdAt: string;
  pay: PayHandlers;
  onPaid: (() => Promise<unknown>) | undefined;
}) {
  const now = useServerNow();
  const ends = holdEndsAt(b.kind, createdAt);
  if (ends !== null && now < ends)
    return stored ? (
      <Banner tone="info" message={CHECKING_PAYMENT} />
    ) : (
      <PayNowBanner booking={b} pay={pay} />
    );
  return <HoldEndedBanner booking={b} userId={userId} stored={stored} pay={pay} onPaid={onPaid} />;
}

/** A payment may still be clearing when a hold ends, so the server is asked first. */
function HoldEndedBanner({
  booking: b,
  userId,
  stored,
  pay,
  onPaid,
}: {
  booking: MyBooking;
  userId: string;
  /** This phone has a payment open for it. */
  stored: boolean;
  pay: PayHandlers;
  onPaid: (() => Promise<unknown>) | undefined;
}) {
  const { checking, held, ask } = useEarlierPayment(userId, b.kind, b.id, () => {
    void onPaid?.();
  });
  // A payment page opened here and never paid on reads the same as one still clearing until
  // somebody asks, so they can: nobody is left with "checking" and nothing to press.
  const [cleared, setCleared] = useState(false);
  if (stored && !cleared)
    return (
      <Banner
        tone="info"
        message={held ?? CHECKING_PAYMENT}
        action={{
          label: 'Check again',
          loading: checking,
          onPress: () =>
            void ask(() => {
              setCleared(true);
            }),
        }}
      />
    );
  const listingId = b.listingId ?? null;
  return (
    <Banner
      tone="neutral"
      message={checking ? 'Checking for an earlier payment…' : (held ?? 'This hold has ended')}
      action={
        listingId === null
          ? undefined
          : {
              label: held === null ? 'Book again' : 'Check again',
              loading: checking,
              onPress: () =>
                void ask(() => {
                  pay.onBookAgain(b.kind, listingId);
                }),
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
