import type { HotelBookingRow } from '@/features/customer/schemas/bookings';

/**
 * C10: paid, not cancelled, and a code exists. Stricter than the web: hidden after check-out
 * too (the web still shows it).
 */
export function showCheckInCode(
  row: Pick<HotelBookingRow, 'payment_status' | 'booking_status' | 'check_in_code'>,
): boolean {
  if (row.payment_status !== 'completed') return false;
  const st = row.booking_status;
  if (st === 'cancelled' || st === 'checked_out' || st === 'completed') return false;
  return row.check_in_code !== null && row.check_in_code.trim() !== '';
}

/**
 * How the details screen offers the code: the main action until the guest is checked in, then a
 * secondary one (the stay's main job is done; the desk may still ask for it). Null when hidden.
 */
export function checkInCodeButton(
  row: Pick<
    HotelBookingRow,
    'payment_status' | 'booking_status' | 'check_in_code' | 'checked_in' | 'checked_in_at'
  >,
): 'primary' | 'secondary' | null {
  if (!showCheckInCode(row)) return null;
  const inHouse =
    row.booking_status === 'checked_in' || row.checked_in === true || row.checked_in_at !== null;
  return inHouse ? 'secondary' : 'primary';
}

export function spacedCode(code: string): string {
  const c = code.trim();
  return c.length === 8 ? `${c.slice(0, 4)} ${c.slice(4)}` : c;
}
