// Choose tickets (owner, 2026-12-26, B): how many of each type, and the fan of tickets on top.
import { MAX_TICKETS } from '@/features/customer/domain/checkout/selection';

/** The most of one type they can have now, given the rest of the booking. */
export function ticketCap(t: {
  /** null: no count is kept. */
  remaining: number | null;
  maxPerOrder: number | null;
  /** Of this type. */
  chosen: number;
  /** Across every type. */
  total: number;
}): number {
  const most = Math.min(
    t.remaining ?? MAX_TICKETS,
    t.maxPerOrder ?? MAX_TICKETS,
    t.chosen + (MAX_TICKETS - t.total),
  );
  // Stock can fall under what is already chosen: Continue says so, the number doesn't jump.
  return Math.max(0, t.chosen, most);
}

/** What was typed, as a count they can have. */
export function typedCount(text: string, max: number): number {
  const digits = text.replace(/\D/g, '');
  return digits === '' ? 0 : Math.min(max, Number(digits));
}

const QUICK = [2, 5, 10, 15, 20] as const;
export const quickCounts = (max: number): number[] => QUICK.filter((n) => n <= max);

/** The organiser's own word for it; nothing is called VIP that they didn't. */
export const isVip = (name: string): boolean => /\bv+ip\b/i.test(name);

export type FanCard = { shift: number; tilt: number; vip: boolean };
const FAN_MAX = 5;

/** The tickets chosen so far, spread like a hand of cards; VIP ones last, so on top. */
export function fanOf(total: number, vip: number): FanCard[] {
  const n = Math.min(FAN_MAX, total);
  const gold = Math.min(vip, vip < total ? n - 1 : n);
  return Array.from({ length: n }, (_, i) => {
    const from = i - (n - 1) / 2;
    return {
      shift: from * (n > 3 ? 40 : 56),
      tilt: n === 1 ? -3 : from * 9,
      vip: i >= n - gold,
    };
  });
}
