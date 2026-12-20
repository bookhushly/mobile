import type { IsoDate } from '@/shared/lib/lagosDay';

// The apartment calendar against `/api/vendor/apartments/blocked-dates`: the vendor's blocks are
// stored as ranges with both ends included; a guest's stay holds every night from check-in up to,
// not including, check-out.

/** A vendor's block: every night from `start` to `end`, both included. */
export type Block = { id: string; start: IsoDate; end: IsoDate };
export type Stay = { checkIn: IsoDate; checkOut: IsoDate };
export type VendorApartment = { id: string; name: string };

export type TogglePlan =
  { kind: 'block'; start: IsoDate; end: IsoDate } | { kind: 'unblock'; date: IsoDate };

const DAY_MS = 86_400_000;

function ms(d: IsoDate): number {
  const [y = 0, m = 1, day = 1] = d.split('-').map(Number);
  return Date.UTC(y, m - 1, day);
}

const iso = (t: number): IsoDate => new Date(t).toISOString().slice(0, 10);
const plusDays = (d: IsoDate, n: number): IsoDate => iso(ms(d) + n * DAY_MS);

/** First and last day of the month `anyDay` falls in. */
function monthBounds(anyDay: IsoDate): { first: IsoDate; last: IsoDate } {
  const [y = 0, m = 1] = anyDay.split('-').map(Number);
  return { first: iso(Date.UTC(y, m - 1, 1)), last: iso(Date.UTC(y, m, 0)) };
}

/** Every night from `from` to `to`, both included, clipped to the month. */
function nightsIn(from: IsoDate, to: IsoDate, month: IsoDate): IsoDate[] {
  const { first, last } = monthBounds(month);
  const out: IsoDate[] = [];
  const end = to < last ? to : last;
  for (let d = from > first ? from : first; d <= end; d = plusDays(d, 1)) out.push(d);
  return out;
}

const sortedUnique = (ds: IsoDate[]): IsoDate[] => [...new Set(ds)].sort();

export function blockedNights(blocks: readonly Block[], month: IsoDate): IsoDate[] {
  return sortedUnique(blocks.flatMap((b) => nightsIn(b.start, b.end, month)));
}

export function bookedNights(stays: readonly Stay[], month: IsoDate): IsoDate[] {
  return sortedUnique(
    stays
      .filter((s) => s.checkOut > s.checkIn)
      .flatMap((s) => nightsIn(s.checkIn, plusDays(s.checkOut, -1), month)),
  );
}

/**
 * What tapping `date` does: a free night becomes a one-night block; a blocked night is opened by
 * the route's PATCH, which removes, shortens or splits whatever blocks hold it in one call (web #261).
 */
export function planToggle(blocks: readonly Block[], date: IsoDate): TogglePlan {
  const held = blocks.some((b) => b.start <= date && date <= b.end);
  return held ? { kind: 'unblock', date } : { kind: 'block', start: date, end: date };
}
