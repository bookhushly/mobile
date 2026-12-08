// "Before you go": what deleting the account would take away, said plainly before the
// confirmation (owner decision 2026-12-08). Counts only, from data already loaded; the server's
// own refusal (an upcoming paid booking, contract §1.5) still decides whether it can go through.

import type { TripStatus } from '@/features/customer/domain/trips/trips';

export type Stake = { bookings: number; trips: number };

type Lists = { today: readonly unknown[]; upcoming: readonly unknown[] };

/** null while either list is unknown: a half-loaded count would understate what's lost. */
export function stake(
  bookings: Lists | null,
  trips: readonly { status: TripStatus }[] | undefined,
): Stake | null {
  if (bookings === null || trips === undefined) return null;
  return {
    bookings: bookings.today.length + bookings.upcoming.length,
    trips: trips.filter((t) => t.status === 'planning' || t.status === 'active').length,
  };
}
