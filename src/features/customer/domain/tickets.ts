import type { EventBookingRow } from '@/features/customer/schemas/bookings';
import type { TicketShare } from '@/features/customer/schemas/ticketShares';
import { lagosWhen12, type IsoDate } from '@/shared/lib/lagosDay';

// Printed tickets encode the apex web link; the gate reads the UUID from it (never `www`).
const TICKET_ORIGIN = 'https://bookhushly.com';

export type TicketView = {
  id: string;
  index: number;
  total: number;
  type: string;
  seat: string | null;
  admittedAt: string | null;
  /**
   * What the QR encodes: the server's `print_url` (it holds the reissue key, so never log it), or
   * the bare link when the server sent none.
   */
  printUrl: string;
  /** The ticket is on its way to a friend (`pending`) or is theirs now (`sent`). `to` is an email. */
  away: { to: string; state: 'sent' | 'pending' } | null;
};

function awayOf(
  t: EventBookingRow['tickets'] extends (infer T)[] | null ? T : never,
  outgoing: readonly TicketShare[],
): TicketView['away'] {
  if (t.shared_to) return { to: t.shared_to, state: 'sent' };
  if (t.pending_to) return { to: t.pending_to, state: 'pending' };
  // The database read can't see either: take them from my outgoing shares.
  const mine = outgoing.filter((s) => s.ticketId === t.id && s.toEmail !== null);
  const pending = mine.find((s) => s.status === 'pending');
  if (pending?.toEmail && t.holder !== 'other') return { to: pending.toEmail, state: 'pending' };
  if (t.holder === 'other') {
    const accepted = mine.find((s) => s.status === 'accepted');
    // The recipient's email may be unknown (an old share): it is still not mine to show.
    return { to: accepted?.toEmail ?? '', state: 'sent' };
  }
  return null;
}

/** `outgoing`: my shares, for a row read from the database, which has no sharing columns. */
export function ticketsOf(
  row: EventBookingRow,
  outgoing: readonly TicketShare[] = [],
): TicketView[] {
  const tickets = [...(row.tickets ?? [])].sort((a, b) => a.ticket_index - b.ticket_index);
  return tickets.map((t) => {
    const seat = t.seat ?? row.seat_assignments?.[t.ticket_index - 1]?.seat;
    return {
      id: t.id,
      index: t.ticket_index,
      total: tickets.length,
      type: t.ticket_type,
      seat: typeof seat === 'string' && seat !== '' ? seat : null,
      admittedAt: t.checked_in_at,
      printUrl: t.print_url ?? staticTicketUrl(t.id),
      away: awayOf(t, outgoing),
    };
  });
}

/** The tickets I still hold (a pending send is still mine): what the pager and the wallet show. */
export function ownTickets<T extends { away: TicketView['away'] }>(views: readonly T[]): T[] {
  return views.filter((v) => v.away?.state !== 'sent');
}

/** C6: tickets only for paid, confirmed bookings; "issuing" until the rows exist. */
export function canShowTickets(
  row: Pick<EventBookingRow, 'payment_status' | 'status' | 'tickets'>,
): 'show' | 'issuing' | 'none' {
  if (row.payment_status !== 'completed') return 'none';
  // Paid but still `pending`/null: the webhook hasn't confirmed it yet, so tickets are on the way.
  if (row.status === 'pending' || row.status === null) return 'issuing';
  if (row.status !== 'confirmed') return 'none';
  return (row.tickets ?? []).length > 0 ? 'show' : 'issuing';
}

export function staticTicketUrl(ticketId: string): string {
  return `${TICKET_ORIGIN}/t/${encodeURIComponent(ticketId)}`;
}

/** C8: true unless the listing says printed codes work. Hidden or unknown → never vouch for a static code. */
export function liveOnly(row: EventBookingRow): boolean {
  return row.listing?.require_dynamic_ticket !== false;
}

/** "Admitted at 7:42 pm" today, "Admitted on Sat 10 Oct at 7:42 pm" otherwise (list and viewer). */
export function admittedLine(at: string | null, today: IsoDate): string {
  const when = at === null ? '' : lagosWhen12(at, today);
  return when === '' ? 'Admitted' : `Admitted ${when}`;
}

/** "Ada Obi · Ticket 2 of 3 · VIP · Seat A12": the holder first, when known. */
export function ticketMeta(t: TicketView, holder: string | null): string {
  return [
    holder?.trim(),
    `Ticket ${String(t.index)} of ${String(t.total)}`,
    t.type,
    t.seat === null ? null : `Seat ${t.seat}`,
  ]
    .filter((p): p is string => typeof p === 'string' && p !== '')
    .join(' · ');
}

/** Sending closes this long before the event starts (the server's `sharing_closed` is the authority). */
const SHARING_CLOSES_BEFORE_MS = 2 * 3_600_000;

// A timestamp without a zone ("2026-10-17T00:00:00") is Lagos time (UTC+1, no DST).
const ZONED = /(Z|[+-]\d{2}:?\d{2})$/i;

/** When sending closes (epoch ms): two hours before the start. NaN when the start is unreadable. */
export function sharingCutoff(eventDate: string): number {
  const s = eventDate.trim();
  const start = Date.parse(s.length > 10 && !ZONED.test(s) ? `${s}+01:00` : s);
  return start - SHARING_CLOSES_BEFORE_MS;
}

/**
 * Whether the row offers "Send to a friend": sharing is on, the ticket is mine and unused, not
 * already on its way, the booking isn't one I received, and it is before the cutoff. An
 * unreadable start never hides it: the server decides.
 */
export function canSendTicket(p: {
  ticket: Pick<TicketView, 'admittedAt' | 'away'>;
  available: boolean;
  received: boolean;
  /** `event_time`, else `event_date`. */
  startsAt: string | null;
  nowMs: number;
}): boolean {
  if (!p.available || p.received) return false;
  if (p.ticket.admittedAt !== null || p.ticket.away !== null) return false;
  if (p.startsAt === null) return true;
  const cutoff = sharingCutoff(p.startsAt);
  return !Number.isFinite(cutoff) || p.nowMs < cutoff;
}
