import type { TripMissing } from '@/features/customer/domain/trips/trips';

/** Shown above Next while it is off: what to do to go on. */
export const TRIP_MISSING: Record<TripMissing, string> = {
  services: 'Pick at least one service to continue.',
  name: 'Give your trip a name to continue.',
};
