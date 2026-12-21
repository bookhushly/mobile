import { Ticket, Video } from 'lucide-react-native';
import type { ReactNode } from 'react';

import { eventWhen, packagesLine } from '@/features/customer/domain/detailText';
import { fromEvent } from '@/features/customer/domain/myBookings';
import { useEventJoinLink } from '@/features/customer/hooks/useEventJoinLink';
import { canShowTickets } from '@/features/customer/domain/tickets';
import type { EventBookingRow } from '@/features/customer/schemas/bookings';
import { BookingFrame, type PayHandlers } from '@/features/customer/ui/BookingFrame';
import { sentByLine } from '@/features/customer/ui/actionText';
import { DetailRows } from '@/features/customer/ui/DetailRows';
import { openExternal, openMaps } from '@/features/customer/ui/links';
import { TicketShareSection } from '@/features/customer/ui/TicketShareSection';
import type { IsoDate } from '@/shared/lib/lagosDay';
import { Banner, Button, Stack, Text } from '@/shared/ui';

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
  const b = fromEvent(row, today);
  const tickets = canShowTickets(row);
  const place = b.place;
  // Web PR 272: my own paid online event; the server decides who gets the link. Nothing is said
  // when there's none.
  const joinUrl = useEventJoinLink(userId, row, received !== null, today);
  const showTickets =
    tickets === 'show' ? (
      <Button
        label="Show tickets"
        icon={Ticket}
        // Joining is the one primary action when there's a link; the tickets step back.
        variant={joinUrl === null ? 'primary' : 'secondary'}
        onPress={() => {
          onShowTickets(row.id);
        }}
      />
    ) : null;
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
      footer={
        joinUrl !== null ? (
          <Stack gap="s3">
            <Button
              label="Join online event"
              icon={Video}
              onPress={() => {
                openExternal(joinUrl);
              }}
              testID="join-online-event"
            />
            {showTickets}
          </Stack>
        ) : (
          (showTickets ?? undefined)
        )
      }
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
            ? { label: 'Payment', value: b.paid ? 'Paid' : 'Not paid', amount: row.total_amount }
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
