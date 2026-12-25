import {
  CalendarClock,
  ChevronRight,
  CircleCheck,
  CircleHelp,
  ExternalLink,
  History,
  Map,
  MessageCircle,
  WifiOff,
} from 'lucide-react-native';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { FlatList, RefreshControl, View, type ScrollView } from 'react-native';

import { isPast, requestStage, type Stage } from '@/features/customer/domain/carRental/carStatus';
import { failedRequestsLine } from '@/features/customer/domain/bookingRowText';
import type { Category } from '@/features/customer/domain/discover';
import { mergeByDate, sortByDate } from '@/features/customer/domain/mergeByDate';
import type { BookingKind, MyBooking } from '@/features/customer/domain/myBookings';
import { useCarRequests } from '@/features/customer/hooks/useCarRequests';
import { useLogisticsRequests } from '@/features/customer/hooks/useLogistics';
import type { CarRequest } from '@/features/customer/schemas/carRental';
import type { LogisticsRequest } from '@/features/customer/schemas/logistics';
import type { SecurityRequest } from '@/features/customer/schemas/security';
import { useSecurityRequests } from '@/features/customer/hooks/useSecurity';
import { SecurityRequestRow } from '@/features/customer/ui/security/SecurityRequestRow';
import { useClaim } from '@/features/customer/hooks/useClaim';
import { useMyBookings } from '@/features/customer/hooks/useMyBookings';
import { useIncomingShares } from '@/features/customer/hooks/useTicketShares';
import { useSentNotice } from '@/features/customer/hooks/sentNotice';
import { useUnreadCount } from '@/features/customer/hooks/useUnreadCount';
import { BellButton } from '@/features/customer/ui/BellButton';
import { BookingRow } from '@/features/customer/ui/BookingRow';
import { BrowseTiles } from '@/features/customer/ui/BrowseTiles';
import { CoverPage } from '@/features/customer/ui/CoverPage';
import { CarRequestRow } from '@/features/customer/ui/car/CarRequestRow';
import { LogisticsRequestRow } from '@/features/customer/ui/logistics/LogisticsRequestRow';
import { ClaimCard, claimCardKind } from '@/features/customer/ui/ClaimCard';
import { ClaimSheet } from '@/features/customer/ui/ClaimSheet';
import { ACCEPTED, IncomingShares } from '@/features/customer/ui/IncomingShares';
import { mainAction } from '@/features/customer/ui/mainAction';
import { openWeb } from '@/features/customer/ui/links';
import { CHAT_WITH_NORA, HELP_CENTRE } from '@/features/customer/ui/noraWords';
import { updatedLine } from '@/features/customer/ui/savedAt';
import { StateRow } from '@/features/customer/ui/StateRow';
import { TodayRail } from '@/features/customer/ui/TodayRail';
import { clock } from '@/shared/api/instance';
import { HELP_URL } from '@/shared/config/store';
import { layout, space } from '@/shared/theme';
import {
  Button,
  EmptyState,
  Header,
  Icon,
  ListRow,
  refreshColors,
  Screen,
  SectionHeader,
  SegmentedControl,
  SkeletonRows,
  Stack,
  useMotionTier,
  useWide,
} from '@/shared/ui';

// Brand photos for the pages with nothing to list, never listings.
const HOTEL = require('../../../../assets/images/auth/hotel.webp') as number;
const APARTMENT = require('../../../../assets/images/auth/apartment.webp') as number;
const EVENT = require('../../../../assets/images/auth/event.webp') as number;
const TRIP = require('../../../../assets/images/trips/trip.webp') as number;

// Offline, a refetch waits for a connection instead of failing: stop the spinner, keep the button.
const REFRESH_MAX_MS = 8000;

type Segment = 'upcoming' | 'past';

/** A request-for-quote in Bookings (car rental or logistics). */
type ReqItem =
  | { service: 'car'; r: CarRequest; stage: Stage }
  | { service: 'logistics'; r: LogisticsRequest; stage: Stage }
  | { service: 'security'; r: SecurityRequest; stage: Stage };
type Row =
  | { type: 'booking'; key: string; booking: MyBooking }
  | { type: 'request'; key: string; req: ReqItem };

type Props = {
  userId: string;
  /** The account email, shown masked on the guest bookings card and sheet. */
  email: string;
  onOpenBooking: (kind: BookingKind, id: string) => void;
  onShowTickets: (bookingId: string) => void;
  onShowCheckInCode: (bookingId: string) => void;
  onOpenNotifications: () => void;
  /** A car rental request (Phase 6). */
  onOpenCarRequest: (id: string) => void;
  /** A logistics request (Phase 6). */
  onOpenLogisticsRequest: (id: string) => void;
  /** A security request (Phase 6). */
  onOpenSecurityRequest: (id: string) => void;
  /** The empty state's way on: the Explore tab (final review F3). */
  onBrowse: () => void;
  /** The empty state's category tiles. */
  onBrowseCategory: (category: Category) => void;
  /** The Nora support chat, offered when nothing loads. */
  onChatWithNora: () => void;
  /** Trip planning: the customer's trips (each groups bookings). */
  onOpenTrips: () => void;
  /** A friend's ticket request a push or notification named: it is at the top, highlighted. */
  highlightShareId?: string | null;
};

// Spec §3 Bookings, C3, C16, C17; layout L1 (owner, 2026-12-25).
export function BookingsScreen({
  userId,
  email,
  onOpenBooking,
  onShowTickets,
  onShowCheckInCode,
  onOpenNotifications,
  onOpenCarRequest,
  onOpenLogisticsRequest,
  onOpenSecurityRequest,
  onBrowse,
  onBrowseCategory,
  onChatWithNora,
  onOpenTrips,
  highlightShareId = null,
}: Props) {
  const my = useMyBookings(userId);
  // Car requests load on their own: a failure there never hides the bookings (or reads as none).
  const cars = useCarRequests(userId);
  const sends = useLogisticsRequests(userId);
  const guards = useSecurityRequests(userId);
  const unread = useUnreadCount(userId);
  // Spec E7: where the tickets of a transfer just made went (the booking has left the list).
  const sent = useSentNotice(userId);
  const [segment, setSegment] = useState<Segment>('upcoming');
  const [refreshing, setRefreshing] = useState(false);
  // The requests are the top of the list: arriving from a push brings them into view.
  const listRef = useRef<FlatList<Row>>(null);
  const coverRef = useRef<ScrollView>(null);
  // Reduce Motion (MOTION.md §6): the jump to the top is instant.
  const animated = useMotionTier() !== 'none';
  useEffect(() => {
    if (highlightShareId === null) return;
    listRef.current?.scrollToOffset({ offset: 0, animated });
    coverRef.current?.scrollTo({ y: 0, animated });
  }, [highlightShareId, animated]);
  // Accepting a first ticket swaps the empty page for the list, and the request's own result goes
  // with it: the list says it instead.
  const [accepted, setAccepted] = useState(false);
  // One violet button a page: a request waiting for an answer has it.
  const asked = useIncomingShares(userId).pending.length > 0 || highlightShareId !== null;
  const gutter = useWide() ? layout.tabletGutter : layout.phoneGutter;
  // Spec E4: the guest bookings card, dismissible for the session; one sheet for the flow.
  const claim = useClaim(userId);
  const [claimDismissed, setClaimDismissed] = useState(false);
  const [claiming, setClaiming] = useState(false);
  const cardKind = claimCardKind(claim.counts, claim.blocked);
  const openClaim = () => {
    setClaiming(true);
  };
  const claimCard = (dismissible: boolean) =>
    cardKind === null ? null : (
      <ClaimCard
        kind={cardKind}
        email={email}
        total={claim.counts?.total ?? 0}
        onAdd={openClaim}
        onDismiss={
          dismissible
            ? () => {
                setClaimDismissed(true);
              }
            : undefined
        }
      />
    );

  const refresh = () => {
    setRefreshing(true);
    const timer = setTimeout(() => {
      setRefreshing(false);
    }, REFRESH_MAX_MS);
    void Promise.all([my.refetch(), cars.refetch(), sends.refetch(), guards.refetch()]).finally(
      () => {
        clearTimeout(timer);
        setRefreshing(false);
      },
    );
  };
  const open = (b: MyBooking) => {
    onOpenBooking(b.kind, b.id);
  };
  const refreshControl = (
    <RefreshControl refreshing={refreshing} onRefresh={refresh} {...refreshColors} />
  );

  const lists = my.bookings;
  let body: ReactNode;
  // A page with nothing to list has its own cover in place of the header.
  let cover: ReactNode = null;
  const bell = <BellButton unread={unread} onPress={onOpenNotifications} />;
  const chevron = <Icon as={ChevronRight} size="sm" tone="textSecondary" />;
  const trips = (
    <ListRow
      title="Your trips"
      subtitle="Plan a trip and see what’s booked for it"
      numberOfLines={2}
      leading={<Icon as={Map} size="md" />}
      trailing={chevron}
      onPress={onOpenTrips}
      testID="bookings-trips"
    />
  );
  const sentRow =
    sent.message === null ? null : (
      <StateRow
        icon={CircleCheck}
        success
        title={sent.message}
        onDismiss={sent.dismiss}
        announce
        testID="sent-notice"
      />
    );
  // A friend's request (it loads on its own): shown even while the bookings load or after they fail.
  const incoming = <IncomingShares userId={userId} highlightId={highlightShareId} />;
  const incomingOnCover = (
    <IncomingShares
      userId={userId}
      highlightId={highlightShareId}
      onAccepted={() => {
        setAccepted(true);
      }}
    />
  );
  // No bookings so far and requests still loading: the page's shape isn't known yet, so it waits
  // rather than draw the list and then swap it for the empty page.
  const undecided =
    lists !== null &&
    my.saved === null &&
    lists.today.length + lists.upcoming.length + lists.past.length === 0 &&
    (cars.loading || sends.loading || guards.loading);
  if ((lists === null && my.loading) || undecided) {
    body = (
      <View style={{ gap: space.s5 }}>
        {incoming}
        <SkeletonRows count={6} />
      </View>
    );
  } else if (lists === null) {
    // C17: a failed load never reads as "no bookings".
    cover = (
      <CoverPage
        page="Bookings"
        right={bell}
        cover={HOTEL}
        photos={[APARTMENT, EVENT, TRIP]}
        kind="booking"
        faded
        photosLabel="Three booking cards, faded"
        title="Your bookings are safe"
        message="We couldn’t load them just now. Check your connection, then try again."
        testID="bookings-failed"
        refreshControl={refreshControl}
        notice={
          <>
            {sentRow}
            {incomingOnCover}
          </>
        }
        announce
        scrollRef={coverRef}
        actions={
          <Button
            variant={asked ? 'tonal' : 'primary'}
            label="Try again"
            loading={refreshing}
            onPress={refresh}
          />
        }
      >
        <Stack gap="s2">
          <SectionHeader label="Still not loading?" />
          <ListRow
            title={CHAT_WITH_NORA}
            subtitle="Answers in seconds, any time"
            leading={<Icon as={MessageCircle} size="md" />}
            trailing={chevron}
            onPress={onChatWithNora}
          />
          <ListRow
            title={HELP_CENTRE}
            subtitle="Opens bookhushly.com"
            leading={<Icon as={CircleHelp} size="md" />}
            trailing={<Icon as={ExternalLink} size="sm" tone="textSecondary" />}
            accessibilityLabel={`${HELP_CENTRE}, opens bookhushly.com`}
            onPress={() => {
              openWeb(HELP_URL);
            }}
          />
        </Stack>
      </CoverPage>
    );
  } else {
    // C9: the saved copy holds today and upcoming only, so offline it never claims "no bookings"
    // and never counts the past (spec §5, C17).
    const saved = my.saved !== null;
    const now = clock.serverNow();
    const today = my.today;
    const failed = failedRequestsLine({
      cars: cars.failed,
      logistics: sends.failed,
      security: guards.failed,
    });
    const carRows: ReqItem[] = [
      ...(cars.requests ?? []).map((r) => ({
        service: 'car' as const,
        r,
        stage: requestStage(r, now),
      })),
      ...(sends.requests ?? []).map((r) => ({
        service: 'logistics' as const,
        r,
        stage: requestStage(r, now),
      })),
      ...(guards.requests ?? []).map((r) => ({
        service: 'security' as const,
        r,
        stage: requestStage(r, now),
      })),
    ];
    const carsUpcoming = carRows.filter((c) => !isPast(c.stage));
    const carsPast = carRows.filter((c) => isPast(c.stage));
    const carsShown = segment === 'upcoming' ? carsUpcoming : saved ? [] : carsPast;
    // Requests that failed (or haven't loaded) are unknown, never "none" (C17).
    const carsKnown = cars.requests !== null && sends.requests !== null && guards.requests !== null;
    const nothing =
      !saved &&
      carsKnown &&
      carRows.length === 0 &&
      lists.today.length === 0 &&
      lists.upcoming.length === 0 &&
      lists.past.length === 0;
    const bookingRows = segment === 'upcoming' ? lists.upcoming : saved ? [] : lists.past;
    // One list in date order (owner, 2026-11-23): car requests by pick-up date among the stays and
    // events, soonest first under Upcoming and latest first under Past, as bookings already are.
    const order = segment === 'upcoming' ? 'asc' : 'desc';
    const rows: Row[] = mergeByDate(
      bookingRows.map((b) => ({ date: b.start, item: b })),
      sortByDate(
        carsShown.map((c) => ({ date: c.r.pickupDate, item: c })),
        order,
      ),
      order,
    ).map((x) =>
      x.from === 'a'
        ? { type: 'booking', key: `${x.item.kind}:${x.item.id}`, booking: x.item }
        : { type: 'request', key: `${x.item.service}:${x.item.r.id}`, req: x.item },
    );
    const header = (
      <View style={{ gap: space.s5, paddingBottom: space.s3 }}>
        {sentRow}
        {accepted ? (
          <StateRow
            icon={CircleCheck}
            success
            title={ACCEPTED}
            onDismiss={() => {
              setAccepted(false);
            }}
            announce
            testID="accepted-notice"
          />
        ) : null}
        {my.saved !== null ? (
          <StateRow
            icon={WifiOff}
            title="Saved bookings"
            message={updatedLine(my.saved.savedAt, now)}
            action={{ label: 'Refresh', onPress: refresh, disabled: refreshing }}
            announce
          />
        ) : null}
        {incoming}
        {lists.today.length === 0 ? null : (
          <TodayRail
            bookings={lists.today}
            actionOf={(b) => mainAction(b, my.rows)}
            onOpen={open}
            onShowTickets={(t) => {
              onShowTickets(t.id);
            }}
            onShowCheckInCode={(t) => {
              onShowCheckInCode(t.id);
            }}
          />
        )}
        {claimDismissed ? null : claimCard(true)}
        {trips}
        <SegmentedControl
          value={segment}
          options={[
            {
              value: 'upcoming',
              label: 'Upcoming',
              count: lists.upcoming.length + carsUpcoming.length,
            },
            saved
              ? { value: 'past', label: 'Past' }
              : { value: 'past', label: 'Past', count: lists.past.length + carsPast.length },
          ]}
          onChange={setSegment}
        />
        {failed !== null && !saved ? (
          <StateRow
            art="requests"
            title="Some requests didn’t load"
            message={failed}
            action={{ label: 'Try again', onPress: refresh, disabled: refreshing }}
            announce
            testID="cars-failed"
          />
        ) : null}
      </View>
    );
    let empty: ReactNode;
    if (carsShown.length > 0) empty = null;
    else if (cars.loading || sends.loading || guards.loading) empty = <SkeletonRows count={2} />;
    else if (segment === 'past')
      empty = saved ? (
        <EmptyState icon={History} title="Past bookings show when you’re back online" />
      ) : (
        <EmptyState icon={History} title="No past bookings" />
      );
    else
      empty = saved ? (
        <EmptyState
          icon={CalendarClock}
          title="No saved upcoming bookings"
          message="Pull to refresh when you’re back online"
        />
      ) : (
        <EmptyState icon={CalendarClock} title="No upcoming bookings" />
      );
    if (nothing)
      cover = (
        <CoverPage
          page="Bookings"
          right={bell}
          cover={EVENT}
          photos={[APARTMENT, HOTEL, TRIP]}
          kind="booking"
          photosLabel="Three booking cards"
          title="No bookings yet"
          message="Stays and events you book will show up here"
          testID="bookings-empty"
          scrollRef={coverRef}
          refreshControl={refreshControl}
          notice={
            <>
              {sentRow}
              {incomingOnCover}
              {/* StubHub's "don't see your orders?": the empty page offers the same path. */}
              {claimCard(false)}
            </>
          }
          actions={
            <Button variant={asked ? 'tonal' : 'primary'} label="Browse" onPress={onBrowse} />
          }
        >
          <Stack gap="s5">
            <SectionHeader label="Or start here" />
            <BrowseTiles onBrowse={onBrowseCategory} />
          </Stack>
          {trips}
        </CoverPage>
      );
    body = (
      <FlatList
        ref={listRef}
        data={rows}
        // The gutter is inside the content, so the Today cards can run to the screen's edges.
        style={{ flex: 1, marginHorizontal: -gutter }}
        contentContainerStyle={{ paddingHorizontal: gutter }}
        keyExtractor={(row: Row) => row.key}
        initialNumToRender={10}
        windowSize={7}
        refreshControl={refreshControl}
        ListHeaderComponent={header}
        ListEmptyComponent={empty}
        renderItem={({ item }) =>
          item.type === 'booking' ? (
            <BookingRow booking={item.booking} today={today} onPress={open} />
          ) : item.req.service === 'car' ? (
            <CarRequestRow request={item.req.r} stage={item.req.stage} onPress={onOpenCarRequest} />
          ) : item.req.service === 'logistics' ? (
            <LogisticsRequestRow
              request={item.req.r}
              stage={item.req.stage}
              onPress={onOpenLogisticsRequest}
            />
          ) : (
            <SecurityRequestRow
              request={item.req.r}
              stage={item.req.stage}
              onPress={onOpenSecurityRequest}
            />
          )
        }
      />
    );
  }

  return (
    <>
      {cover ?? <Screen header={<Header title="Bookings" right={bell} />}>{body}</Screen>}
      <ClaimSheet
        visible={claiming}
        email={email}
        state={claim.state}
        resendAt={claim.resendAt}
        onSend={claim.send}
        onVerify={claim.verify}
        onClose={() => {
          claim.reset();
          setClaiming(false);
        }}
      />
    </>
  );
}
