// What the web's cancel routes write (app/api/bookings/{event|apartment|hotel}/[id]/cancel):
// events and apartments mark a paid booking `refunded` and leave an unpaid one's payment status
// alone; hotels change only `booking_status` (the refund is recorded on the payments row).

type Row = Record<string, unknown>;

const PAID = ['completed', 'paid'];

export function cancelRow(kind: string, row: Row): void {
  if (kind === 'hotel') {
    row.booking_status = 'cancelled';
    return;
  }
  if (kind === 'event') row.status = 'cancelled';
  else row.booking_status = 'cancelled';
  if (PAID.includes(String(row.payment_status))) row.payment_status = 'refunded';
}
