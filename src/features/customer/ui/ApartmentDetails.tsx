import type { ReactNode } from 'react';

import {
  dayAt,
  guestsCount,
  joinAddress,
  nightsLabel,
  paymentWord,
} from '@/features/customer/domain/detailText';
import { fromApartment } from '@/features/customer/domain/myBookings';
import type { ApartmentBookingRow } from '@/features/customer/schemas/bookings';
import { BookingFrame, type PayHandlers } from '@/features/customer/ui/BookingFrame';
import { DetailRows } from '@/features/customer/ui/DetailRows';
import { openMaps } from '@/features/customer/ui/links';
import { daysBetween, stayRange, type IsoDate } from '@/shared/lib/lagosDay';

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
};

// C12 apartment: area, address (→ Maps), dates and nights, check-in/out times, guests, payment.
export function ApartmentDetails({ row, userId, pay, today, onBack, onRefresh, manage }: Props) {
  const b = fromApartment(row, today);
  const a = row.apartment;
  const address = joinAddress([a?.address, a?.area, a?.city]);
  const nights = row.number_of_nights ?? daysBetween(row.check_in_date, row.check_out_date);
  const dates = stayRange(row.check_in_date, row.check_out_date);
  return (
    <BookingFrame
      booking={b}
      userId={userId}
      pay={pay}
      onBack={onBack}
      onRefresh={onRefresh}
      manage={manage}
    >
      <DetailRows
        rows={[
          { label: 'Area', value: b.place ?? '' },
          address === null
            ? null
            : {
                label: 'Address',
                value: address,
                onPress: () => {
                  openMaps(address);
                },
              },
          { label: 'Dates', value: nights > 0 ? `${dates} · ${nightsLabel(nights)}` : dates },
          {
            label: 'Check-in',
            value: dayAt(row.check_in_date, a?.check_in_time ?? null, 'from'),
            beside: {
              label: 'Check-out',
              value: dayAt(row.check_out_date, a?.check_out_time ?? null, 'by'),
            },
          },
          { label: 'Guests', value: guestsCount(row.number_of_guests) ?? '' },
          {
            label: 'Payment',
            value: paymentWord('apartment', row.payment_status),
            amount: row.total_amount,
          },
        ]}
      />
    </BookingFrame>
  );
}
