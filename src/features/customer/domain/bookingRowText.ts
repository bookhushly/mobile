import { countdown, whenLine } from '@/features/customer/domain/journey';
import { kindWord, type MyBooking } from '@/features/customer/domain/myBookings';
import type { IsoDate } from '@/shared/lib/lagosDay';

/** The pill's words: what they still have to do, else the status (owner, 2026-12-25, L1). */
export function statusWord(b: MyBooking): string {
  return b.pending ? 'Finish paying' : b.status;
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

/** Which kinds of request didn't load, in words; null when all did. */
export function failedRequestsLine(failed: {
  cars: boolean;
  logistics: boolean;
  security: boolean;
}): string | null {
  const names = [
    failed.cars ? 'car rentals' : null,
    failed.logistics ? 'deliveries' : null,
    failed.security ? 'security' : null,
  ].filter((n): n is string => n !== null);
  const last = names.pop();
  if (last === undefined) return null;
  const all = names.length === 0 ? last : `${names.join(', ')} and ${last}`;
  return `${all.charAt(0).toUpperCase()}${all.slice(1)}`;
}
