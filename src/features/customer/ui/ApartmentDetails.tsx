import type { ReactNode } from 'react';

import { directionsTo, joinAddress, stayDates } from '@/features/customer/domain/detailText';
import { moneyBack } from '@/features/customer/domain/moneyBack';
import { fromApartment } from '@/features/customer/domain/myBookings';
import type { ApartmentBookingRow } from '@/features/customer/schemas/bookings';
import { BookingFrame, type PayHandlers } from '@/features/customer/ui/BookingFrame';
import { PaidSection, WhoSection } from '@/features/customer/ui/BookingSections';
import { MomentCard } from '@/features/customer/ui/MomentCard';
import { useMomentCard } from '@/features/customer/ui/useMomentCard';
import type { IsoDate } from '@/shared/lib/lagosDay';

type Props = {
  /** The signed-in customer (the pending-payment banner, P21). */
  userId: string;
  /** Pay now / Book again on a pending booking (P21). */
  pay: PayHandlers;
  row: ApartmentBookingRow;
  today: IsoDate;
  onBack: () => void;
  onRefresh: () => Promise<unknown>;
  /** The Manage booking section (spec E9). */
  manage?: ReactNode;
  onHelp: () => void;
  /** "Write a review" on the card. */
  onReview: () => void;
};

// C12 apartment: the card (dates with the apartment's times, Directions), who, payment.
export function ApartmentDetails({
  row,
  userId,
  pay,
  today,
  onBack,
  onRefresh,
  manage,
  onHelp,
  onReview,
}: Props) {
  const b = fromApartment(row, today);
  const a = row.apartment;
  const address = joinAddress([a?.address, a?.area, a?.city]);
  const back = moneyBack(row);
  const card = useMomentCard({
    userId,
    booking: b,
    target: { kind: 'apartment', row },
    today,
    checkOutTime: a?.check_out_time ?? null,
    directions: directionsTo(b.title, address),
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
    >
      <MomentCard
        moment={card.moment}
        when={stayDates(b, a?.check_in_time ?? null, a?.check_out_time ?? null)}
        actions={card.actions}
      />
      <WhoSection userId={userId} profile={card.profile} total={row.number_of_guests} />
      <PaidSection kind="apartment" row={row} />
    </BookingFrame>
  );
}
