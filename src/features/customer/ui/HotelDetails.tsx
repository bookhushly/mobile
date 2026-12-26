import { QrCode } from 'lucide-react-native';
import type { ReactNode } from 'react';

import { checkInCodeButton } from '@/features/customer/domain/checkInCode';
import { directionsTo, joinAddress, stayDates } from '@/features/customer/domain/detailText';
import { moneyBack } from '@/features/customer/domain/moneyBack';
import { fromHotel } from '@/features/customer/domain/myBookings';
import type { HotelBookingRow } from '@/features/customer/schemas/bookings';
import { BookingFrame, type PayHandlers } from '@/features/customer/ui/BookingFrame';
import { PaidSection, RoomSection, WhoSection } from '@/features/customer/ui/BookingSections';
import { MomentCard } from '@/features/customer/ui/MomentCard';
import { useMomentCard } from '@/features/customer/ui/useMomentCard';
import type { IsoDate } from '@/shared/lib/lagosDay';
import { Button } from '@/shared/ui';

type Props = {
  /** The signed-in customer (the pending-payment banner, P21). */
  userId: string;
  /** Pay now / Book again on a pending booking (P21). */
  pay: PayHandlers;
  row: HotelBookingRow;
  today: IsoDate;
  onBack: () => void;
  onRefresh: () => Promise<unknown>;
  /** The Manage booking section (spec E9). */
  manage?: ReactNode;
  onHelp: () => void;
  /** "Write a review" on the card. */
  onReview: () => void;
  onShowCheckInCode: (bookingId: string) => void;
};

// C12 hotel: the card (dates with the hotel's times, Directions), who, the room, payment.
// No room number: customers can't read rooms.
export function HotelDetails({
  row,
  userId,
  pay,
  today,
  onBack,
  onRefresh,
  manage,
  onHelp,
  onReview,
  onShowCheckInCode,
}: Props) {
  const b = fromHotel(row, today);
  const h = row.hotel;
  const address = joinAddress([h?.address, h?.city, h?.state]);
  // Once checked in, the code is no longer the stay's main action: it steps back to secondary.
  const codeButton = checkInCodeButton(row);
  const back = moneyBack(row);
  const card = useMomentCard({
    userId,
    booking: b,
    target: { kind: 'hotel', row },
    today,
    checkOutTime: h?.check_out_time ?? null,
    directions: directionsTo(b.title, address),
    hasCode: codeButton !== null,
    back,
    pay,
    onHelp,
    onReview,
  });
  return (
    <BookingFrame
      booking={b}
      userId={userId}
      pay={pay}
      onBack={onBack}
      onRefresh={onRefresh}
      manage={manage}
      address={address}
      back={back}
      footer={
        codeButton !== null ? (
          <Button
            label="Show check-in code"
            icon={QrCode}
            variant={codeButton}
            onPress={() => {
              onShowCheckInCode(row.id);
            }}
          />
        ) : undefined
      }
    >
      <MomentCard
        moment={card.moment}
        when={stayDates(b, h?.check_in_time ?? null, h?.check_out_time ?? null)}
        actions={card.actions}
      />
      <WhoSection
        userId={userId}
        profile={card.profile}
        total={(row.adults ?? 0) + (row.children ?? 0)}
        adults={row.adults}
        numChildren={row.children}
      />
      <RoomSection room={row.room_type} />
      <PaidSection kind="hotel" row={row} />
    </BookingFrame>
  );
}
