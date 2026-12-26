import { countdown, whenLine } from '@/features/customer/domain/journey';
import { kindWord, shownStatus, type MyBooking } from '@/features/customer/domain/myBookings';
import type { IsoDate } from '@/shared/lib/lagosDay';

/** The pill's words: what they still have to do, else the status (owner, 2026-12-25, L1). */
export function statusWord(b: MyBooking): string {
  return b.pending ? 'Finish paying' : shownStatus(b);
}

/**
 * A row in Bookings (owner, 2026-12-25, L1): how soon it is over the name, its dates under it. A
 * past booking leads with what it was, since its status is on the pill.
 */
export function rowText(b: MyBooking, today: IsoDate): { lead: string; line: string } {
  const past = b.next === 'Attended' ? `${kindWord(b.kind)} · Attended` : kindWord(b.kind);
  return {
    lead: b.when === 'past' ? past : countdown(b, today),
    line: whenLine({ ...b, place: null }),
  };
}

/** By which failed: cars, deliveries, security. */
const FAILED_LINES: Record<string, string> = {
  '100': 'Car rentals',
  '010': 'Deliveries',
  '001': 'Security',
  '110': 'Car rentals and deliveries',
  '101': 'Car rentals and security',
  '011': 'Deliveries and security',
  '111': 'Car rentals, deliveries and security',
};

/** Which kinds of request didn't load, in words; null when all did. */
export function failedRequestsLine(failed: {
  cars: boolean;
  logistics: boolean;
  security: boolean;
}): string | null {
  // Whole sentences, never joined pieces: other languages order and join them differently.
  const key = [failed.cars, failed.logistics, failed.security].map((f) => (f ? '1' : '0')).join('');
  return FAILED_LINES[key] ?? null;
}
