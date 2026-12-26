import { Ticket, Video } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { View } from 'react-native';

import { directionsTo, eventDates, packagesLine } from '@/features/customer/domain/detailText';
import { moneyBack } from '@/features/customer/domain/moneyBack';
import { fromEvent } from '@/features/customer/domain/myBookings';
import { canShowTickets } from '@/features/customer/domain/tickets';
import { useEventJoinLink } from '@/features/customer/hooks/useEventJoinLink';
import type { EventBookingRow } from '@/features/customer/schemas/bookings';
import { BookingFrame, type PayHandlers } from '@/features/customer/ui/BookingFrame';
import { sentByLine } from '@/features/customer/ui/actionText';
import { PaidSection } from '@/features/customer/ui/BookingSections';
import { openExternal } from '@/features/customer/ui/links';
import { MomentCard } from '@/features/customer/ui/MomentCard';
import { TicketShareSection } from '@/features/customer/ui/TicketShareSection';
import { useMomentCard } from '@/features/customer/ui/useMomentCard';
import type { IsoDate } from '@/shared/lib/lagosDay';
import { space } from '@/shared/theme';
import { Banner, Button, Skeleton, Stack, Text, TextLink, useDensity } from '@/shared/ui';

type Props = {
  /** The signed-in customer (the pending-payment banner, P21). */
  userId: string;
  /** The session email (a ticket is never sent to it). */
  email: string;
  /** Pay now / Book again on a pending booking (P21). */
  pay: PayHandlers;
  row: EventBookingRow;
  today: IsoDate;
  onBack: () => void;
  onRefresh: () => Promise<unknown>;
  /** The Manage booking section (spec E9). */
  manage?: ReactNode;
  onHelp: () => void;
  /** "Write a review" on the card. */
  onReview: () => void;
  onShowTickets: (bookingId: string) => void;
  /** Set when a friend sent me these tickets: who from; no payment, no sending on. */
  received?: { fromName: string } | null;
};

// C12 event: the card (date and time, Directions), tickets, packages and payment, Show tickets.
export function EventDetails({
  row,
  userId,
  email,
  pay,
  today,
  onBack,
  onRefresh,
  manage,
  onHelp,
  onReview,
  onShowTickets,
  received = null,
}: Props) {
  const d = useDensity();
  const b = fromEvent(row, today);
  const tickets = canShowTickets(row);
  const place = b.place;
  const back = moneyBack(row);
  const card = useMomentCard({
    userId,
    booking: b,
    target: received === null ? { kind: 'event', row } : null,
    today,
    // An online event has nowhere to go to.
    directions: directionsTo(null, place, row.listing?.is_online === 'true'),
    ...(received === null ? { back } : {}),
    pay,
    onHelp,
    onReview,
  });
  // Web PR 272: my own paid online event; the server decides who gets the link. Nothing is said
  // when it gives none; a failed read says so (never "no link").
  const join = useEventJoinLink(userId, row, received !== null, today);
  // Review round 1: while the link loads, its place is held and Show tickets is secondary from the
  // first frame, so Join appears in place, never under the thumb. Only "no link" (or a failure)
  // brings Show tickets back to primary.
  const joinSlot = join.state === 'link' || join.state === 'loading';
  const showTickets =
    tickets === 'show' ? (
      <Button
        label="Show tickets"
        icon={Ticket}
        variant={joinSlot ? 'secondary' : 'primary'}
        onPress={() => {
          onShowTickets(row.id);
        }}
      />
    ) : null;
  const joinLine =
    join.state === 'failed' ? (
      <View
        testID="join-failed"
        style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.s2 }}
      >
        <Text variant="bodySm" tone="textSecondary">
          Couldn’t load your join link.
        </Text>
        <TextLink label="Try again" onPress={join.retry} />
      </View>
    ) : null;
  const footer =
    joinSlot || joinLine !== null ? (
      <Stack gap="s3">
        {join.state === 'link' ? (
          <Button
            label="Join online event"
            icon={Video}
            accessibilityHint="Opens in another app"
            onPress={() => {
              openExternal(join.url);
            }}
            testID="join-online-event"
          />
        ) : join.state === 'loading' ? (
          // The button's own height, so nothing moves when it arrives.
          <View testID="join-pending" style={{ minHeight: d.controlHeight }}>
            <Skeleton height={d.controlHeight} radius="rFull" />
          </View>
        ) : null}
        {showTickets}
        {joinLine}
      </Stack>
    ) : (
      (showTickets ?? undefined)
    );
  return (
    <BookingFrame
      booking={b}
      userId={userId}
      pay={pay}
      onBack={onBack}
      onRefresh={onRefresh}
      manage={manage}
      address={place}
      back={back}
      notice={
        tickets === 'issuing' ? (
          <Banner tone="neutral" message="Your tickets are being issued — pull to refresh" />
        ) : null
      }
      footer={footer}
    >
      <MomentCard
        // Tickets from a friend: who sent them matters more than "you're all set".
        moment={
          received === null
            ? card.moment
            : { heading: card.moment.heading, sub: sentByLine(received.fromName) }
        }
        when={eventDates(b)}
        actions={card.actions}
      />
      {tickets === 'show' ? (
        <TicketShareSection
          userId={userId}
          email={email}
          row={row}
          today={today}
          received={received !== null}
        />
      ) : null}
      {received === null ? (
        <PaidSection kind="event" row={row} bought={packagesLine(row.ticket_details)} />
      ) : null}
    </BookingFrame>
  );
}
