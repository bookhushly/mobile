import { Ticket } from 'lucide-react-native';
import type { ReactNode } from 'react';

import { eventWhen, packagesLine } from '@/features/customer/domain/detailText';
import { fromEvent } from '@/features/customer/domain/myBookings';
import { canShowTickets } from '@/features/customer/domain/tickets';
import type { EventBookingRow } from '@/features/customer/schemas/bookings';
import { BookingFrame, type PayHandlers } from '@/features/customer/ui/BookingFrame';
import { DetailRows } from '@/features/customer/ui/DetailRows';
import { openMaps } from '@/features/customer/ui/links';
import { TicketShareSection } from '@/features/customer/ui/TicketShareSection';
import type { IsoDate } from '@/shared/lib/lagosDay';
import { Banner, Button } from '@/shared/ui';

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
}: Props) {
  const b = fromEvent(row, today);
  const tickets = canShowTickets(row);
  const place = b.place;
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
        tickets === 'show' ? (
          <Button
            label="Show tickets"
            icon={Ticket}
            onPress={() => {
              onShowTickets(row.id);
            }}
          />
        ) : undefined
      }
    >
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
          { label: 'Packages', value: packagesLine(row.ticket_details) ?? '' },
          { label: 'Payment', value: b.paid ? 'Paid' : 'Not paid', amount: row.total_amount },
        ]}
      />
      {tickets === 'show' ? (
        <TicketShareSection userId={userId} email={email} row={row} today={today} />
      ) : null}
    </BookingFrame>
  );
}
