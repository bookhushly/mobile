import { Ticket, Video } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { View } from 'react-native';

import { eventWhen, packagesLine, paymentWord } from '@/features/customer/domain/detailText';
import { fromEvent } from '@/features/customer/domain/myBookings';
import { canShowTickets } from '@/features/customer/domain/tickets';
import { useEventJoinLink } from '@/features/customer/hooks/useEventJoinLink';
import type { EventBookingRow } from '@/features/customer/schemas/bookings';
import { BookingFrame, type PayHandlers } from '@/features/customer/ui/BookingFrame';
import { sentByLine } from '@/features/customer/ui/actionText';
import { DetailRows } from '@/features/customer/ui/DetailRows';
import { openExternal, openMaps } from '@/features/customer/ui/links';
import { TicketShareSection } from '@/features/customer/ui/TicketShareSection';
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
  onShowTickets: (bookingId: string) => void;
  /** Set when a friend sent me these tickets: who from; no payment, no sending on. */
  received?: { fromName: string } | null;
};

// C12 event: date and time, venue (→ Maps), packages, payment, tickets, Show tickets.
export function EventDetails({
  row,
  userId,
  email,
  pay,
  today,
  onBack,
  onRefresh,
  manage,
  onShowTickets,
  received = null,
}: Props) {
  const d = useDensity();
  const b = fromEvent(row, today);
  const tickets = canShowTickets(row);
  const place = b.place;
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
      notice={
        tickets === 'issuing' ? (
          <Banner tone="neutral" message="Your tickets are being issued — pull to refresh" />
        ) : null
      }
      footer={footer}
    >
      {received === null ? null : <Text variant="bodyStrong">{sentByLine(received.fromName)}</Text>}
      <DetailRows
        rows={[
          { label: 'Date', value: eventWhen(b.start, b.end, b.time) },
          place === null
            ? null
            : {
                label: 'Venue',
                value: place,
                onPress: () => {
                  openMaps(place);
                },
              },
          received === null
            ? { label: 'Packages', value: packagesLine(row.ticket_details) ?? '' }
            : null,
          received === null
            ? {
                label: 'Payment',
                value: paymentWord('event', row.payment_status),
                amount: row.total_amount,
              }
            : null,
        ]}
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
    </BookingFrame>
  );
}
