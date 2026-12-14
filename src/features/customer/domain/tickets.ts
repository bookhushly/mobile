import type { EventBookingRow } from '@/features/customer/schemas/bookings';
import type { TicketShare } from '@/features/customer/schemas/ticketShares';
import { isIsoDate, lagosWhen12, type IsoDate } from '@/shared/lib/lagosDay';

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

/** The listing's start fields: `event_date` (a date or a zoneless timestamp) and `event_time`. */
export type EventStart = { date: string | null; time: string | null };

// A timestamp without a zone ("2026-10-17T00:00:00") is Lagos time (UTC+1, no DST).
const ZONED = /(Z|[+-]\d{2}:?\d{2})$/i;
// A Postgres `time`: "19:00:00" or "19:00".
const CLOCK = /^([01]?\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/;

/**
 * When the event starts (epoch ms), in Lagos: the date with its `time` ("19:00:00"), or midnight
 * Lagos when there is no time. A full instant in `time` is read as it is. Null when unreadable.
 */
export function eventStartMs(s: EventStart): number | null {
  const time = s.time?.trim() ?? '';
  if (time.length > 10) {
    const t = Date.parse(ZONED.test(time) ? time : `${time}+01:00`);
    if (Number.isFinite(t)) return t;
  }
  const day = s.date?.trim().slice(0, 10) ?? '';
  if (!isIsoDate(day)) return null;
  const c = CLOCK.exec(time);
  const hhmmss =
    c === null ? '00:00:00' : `${(c[1] ?? '0').padStart(2, '0')}:${c[2] ?? '00'}:${c[3] ?? '00'}`;
  const t = Date.parse(`${day}T${hhmmss}+01:00`);
  return Number.isFinite(t) ? t : null;
}

/**
 * When sending closes (epoch ms): two hours before the start, so 22:00 Lagos the evening before
 * when only the day is known. NaN when the start is unreadable.
 */
export function sharingCutoff(s: EventStart): number {
  const start = eventStartMs(s);
  return start === null ? NaN : start - SHARING_CLOSES_BEFORE_MS;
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
  start: EventStart;
  nowMs: number;
}): boolean {
  if (!p.available || p.received) return false;
  if (p.ticket.admittedAt !== null || p.ticket.away !== null) return false;
  const cutoff = sharingCutoff(p.start);
  return !Number.isFinite(cutoff) || p.nowMs < cutoff;
}
