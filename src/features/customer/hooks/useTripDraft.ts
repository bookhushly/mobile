import * as Crypto from 'expo-crypto';

import { EMPTY_TRIP, TRIP_STEPS } from '@/features/customer/domain/trips/trips';
import { makeDraftStore } from '@/features/customer/hooks/draftStore';
import { registerAlwaysWipe } from '@/shared/lib/signOutGuard';

/** The trip being planned, step by step (in memory; a sign-out forgets it). */
export const useTripDraft = makeDraftStore(EMPTY_TRIP, TRIP_STEPS, 'name');

let id: string | null = null;
/**
 * One id per trip being planned, for as long as its answers are kept: a retry after a lost answer
 * can't make a second trip, even after closing the page and coming back.
 */
export const plannedTripId = (): string => (id ??= Crypto.randomUUID());
/** It was created (`only` that one), or forgotten at sign-out: the next one is another trip. */
export function forgetPlannedTrip(only?: string): void {
  if (only !== undefined && only !== id) return;
  id = null;
  useTripDraft.getState().start();
}
registerAlwaysWipe(() => {
  forgetPlannedTrip();
  return Promise.resolve();
});
