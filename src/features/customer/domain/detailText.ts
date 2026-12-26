// Pure text for the booking details screen (C12).
import { clockLabel, type BookingKind } from '@/features/customer/domain/myBookings';
import { formatNaira } from '@/shared/lib/formatNaira';
import { daysBetween, shortDate, type IsoDate } from '@/shared/lib/lagosDay';

function plural(n: number, one: string, many: string): string {
  return `${String(n)} ${n === 1 ? one : many}`;
}

/** `ticket_details` → "2 × VIP, 1 × Regular"; null when there's nothing to say. */
export function packagesLine(details: Readonly<Record<string, number>> | null): string | null {
  if (details === null) return null;
  const parts = Object.entries(details)
    .filter(([name, n]) => name.trim() !== '' && Number.isInteger(n) && n > 0)
    .map(([name, n]) => `${String(n)} × ${name}`);
  return parts.length === 0 ? null : parts.join(', ');
}

/** "2 adults, 1 child"; null when neither is known. */
export function guestsLine(adults: number | null, children: number | null): string | null {
  const parts: string[] = [];
  if (adults !== null && adults > 0) parts.push(plural(adults, 'adult', 'adults'));
  if (children !== null && children > 0) parts.push(plural(children, 'child', 'children'));
  return parts.length === 0 ? null : parts.join(', ');
}

export function guestsCount(n: number | null): string | null {
  return n === null || n <= 0 ? null : plural(n, 'guest', 'guests');
}

export function nightsLabel(n: number): string {
  return plural(n, 'night', 'nights');
}

/** Apple Maps on iOS, Google Maps elsewhere; the query is the venue or address as written. */
export function mapsUrl(query: string, os: string): string {
  const q = encodeURIComponent(query.trim());
  return os === 'ios' ? `https://maps.apple.com/?q=${q}` : `https://maps.google.com/?q=${q}`;
}

/** "Wed 15 Oct · from 2:00 pm" (stays) or "Sun 18 Oct · 7:00 pm" (events); the day alone without a time. */
export function dayAt(d: IsoDate, time: string | null, word?: 'from' | 'by'): string {
  const t = clockLabel(time);
  if (t === null) return shortDate(d);
  return `${shortDate(d)} · ${word === undefined ? t : `${word} ${t}`}`;
}

/** An event's date line: one day with its time, or a multi-day run. */
export function eventWhen(start: IsoDate, end: IsoDate, time: string | null): string {
  if (daysBetween(start, end) > 0) {
    const t = clockLabel(time);
    const run = `${shortDate(start)} – ${shortDate(end)}`;
    return t === null ? run : `${run} · ${t}`;
  }
  return dayAt(start, time);
}

/** The two dates of a stay, as the page's top card shows them. */
export function stayDates(
  s: { start: IsoDate; end: IsoDate },
  from: string | null,
  by: string | null,
): { label: string; value: string }[] {
  return [
    { label: 'Check-in', value: dayAt(s.start, from, 'from') },
    { label: 'Check-out', value: dayAt(s.end, by, 'by') },
  ];
}

/** An event's date, or its first and last day when it runs over several. */
export function eventDates(e: {
  start: IsoDate;
  end: IsoDate;
  time: string | null;
}): { label: string; value: string }[] {
  const first = dayAt(e.start, e.time);
  return daysBetween(e.start, e.end) > 0
    ? [
        { label: 'Starts', value: first },
        { label: 'Ends', value: shortDate(e.end) },
      ]
    : [{ label: 'Date', value: first }];
}

/** "12 Marina Rd, Lagos, Lagos State" from the parts that exist; null when none do. */
export function joinAddress(parts: readonly (string | null | undefined)[]): string | null {
  // A part already in the line (as one of its comma-separated pieces) is left out, so a street
  // address ending "…, Lagos" plus city "Lagos" and state "Lagos" reads "Lagos" once.
  const pieces: string[] = [];
  for (const p of parts) {
    const t = typeof p === 'string' ? p.trim() : '';
    if (t === '') continue;
    const known = pieces.flatMap((x) => x.split(',').map((y) => y.trim().toLowerCase()));
    if (!known.includes(t.toLowerCase())) pieces.push(t);
  }
  return pieces.length > 0 ? pieces.join(', ') : null;
}

/**
 * The Payment row's word. Each table spells "paid" its own way (event and hotel `completed`,
 * apartment `paid`); money that went back reads as refunded, never "Not paid".
 */
export function paymentWord(
  kind: BookingKind,
  status: string | null,
): 'Paid' | 'Refunded' | 'Partly refunded' | 'Not paid' {
  if (status === 'refunded') return 'Refunded';
  if (status === 'partially_refunded') return 'Partly refunded';
  const paid = kind === 'apartment' ? 'paid' : 'completed';
  return status === paid ? 'Paid' : 'Not paid';
}

/**
 * What went back. The amount decides: hotels store `refunded` whatever it was, and a cancel can
 * write the status before the refund is tried, the amount only once it went through. With no amount
 * (some older refunds too) it is `unconfirmed`: neither "refunded" nor "not refunded".
 */
export function moneyBack(row: {
  payment_status: string | null;
  total_amount: number | null;
  refund_amount?: number | null | undefined;
}): 'full' | 'part' | 'unconfirmed' | 'none' {
  if (row.payment_status !== 'refunded' && row.payment_status !== 'partially_refunded')
    return 'none';
  const back = row.refund_amount ?? 0;
  if (back <= 0) return 'unconfirmed';
  if (row.total_amount === null) return row.payment_status === 'refunded' ? 'full' : 'part';
  return back < row.total_amount ? 'part' : 'full';
}

/** Where Directions goes: the place by name and address; null when there is nowhere to go. */
export function directionsTo(
  name: string | null,
  address: string | null,
  online = false,
): string | null {
  if (address === null || online || /^(online\b|virtual( event)?$)/i.test(address.trim()))
    return null;
  const n = name?.trim() ?? '';
  return n === '' || address.toLowerCase().includes(n.toLowerCase()) ? address : `${n}, ${address}`;
}

/** The Payment row: a refund smaller than the total says how much went back. */
export function paymentLine(
  kind: BookingKind,
  row: {
    payment_status: string | null;
    total_amount: number | null;
    refund_amount?: number | null | undefined;
  },
): string {
  const back = moneyBack(row);
  if (back === 'part') return `${formatNaira(row.refund_amount ?? 0)} refunded`;
  if (back === 'unconfirmed') return 'Refund not confirmed';
  return paymentWord(kind, row.payment_status);
}
