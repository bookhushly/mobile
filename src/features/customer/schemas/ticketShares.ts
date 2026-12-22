import { z } from 'zod';

// Ticket sharing (web plan 2026-12-10-ticket-sharing-web, tasks 4 and 5). Request bodies are
// built through these schemas; every response is parsed, and the server's snake_case becomes
// camelCase here.

export const SHARE_STATUSES = ['pending', 'accepted', 'declined', 'cancelled', 'expired'] as const;
export type ShareStatus = (typeof SHARE_STATUSES)[number];
const status = z.enum(SHARE_STATUSES);

export type TicketShare = {
  id: string;
  ticketId: string;
  bookingId: string;
  status: ShareStatus;
  createdAt: string;
  decidedAt: string | null;
  /** Only the sender sees it. */
  toEmail: string | null;
  /** Only the recipient sees it. */
  fromName: string | null;
  ticket: { type: string; index: number; seat: string | null };
  event: { id: string; title: string | null; eventDate: string | null; location: string | null };
};

/** What `POST /api/tickets/{id}/share` answers with: the new pending share, without the event. */
export type SentShare = {
  id: string;
  ticketId: string;
  toEmail: string;
  status: 'pending';
  createdAt: string;
};

/** The email trimmed and lowercased, as the server compares it. */
export const shareRequest = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email()),
});

export const sentShareBody = z
  .object({
    share: z.object({
      id: z.string(),
      ticket_id: z.string(),
      to_email: z.string(),
      status: z.literal('pending'),
      created_at: z.string(),
    }),
  })
  .transform(({ share: s }): SentShare => ({
    id: s.id,
    ticketId: s.ticket_id,
    toEmail: s.to_email,
    status: s.status,
    createdAt: s.created_at,
  }));

export const cancelShareBody = z.object({ ok: z.literal(true) });

const shareRow = z
  .object({
    id: z.string(),
    ticket_id: z.string(),
    booking_id: z.string(),
    status,
    created_at: z.string(),
    decided_at: z.string().nullable(),
    to_email: z.string().nullish(),
    from_name: z.string().nullish(),
    ticket: z.object({
      ticket_type: z.string(),
      ticket_index: z.number().int(),
      seat: z.string().nullable(),
    }),
    event: z.object({
      id: z.string(),
      title: z.string().nullable(),
      event_date: z.string().nullable(),
      location: z.string().nullable(),
    }),
  })
  .transform((s): TicketShare => ({
    id: s.id,
    ticketId: s.ticket_id,
    bookingId: s.booking_id,
    status: s.status,
    createdAt: s.created_at,
    decidedAt: s.decided_at,
    toEmail: s.to_email ?? null,
    fromName: s.from_name ?? null,
    ticket: { type: s.ticket.ticket_type, index: s.ticket.ticket_index, seat: s.ticket.seat },
    event: {
      id: s.event.id,
      title: s.event.title,
      eventDate: s.event.event_date,
      location: s.event.location,
    },
  }));

/**
 * One odd row (an unknown status, a ticket or event the server couldn't join) is dropped on its
 * own, as the received groups are: the rest of the list still shows. A share without its booking,
 * ticket or event couldn't be drawn honestly, so it isn't made nullable. Nothing answerable is
 * lost: the server marks a pending share whose ticket or event it can't find `expired`
 * (web app/api/tickets/shares/route.js, effectiveStatus: no cutoff → expired).
 */
export const sharesBody = z
  .object({ shares: z.array(shareRow.nullable().catch(null)) })
  .transform((b) => b.shares.filter((s): s is TicketShare => s !== null));

export type RespondResult = {
  status: 'accepted' | 'declined';
  ticketId?: string;
  bookingId?: string;
};

export const respondBody = z
  .union([
    z.object({
      status: z.literal('accepted'),
      ticket_id: z.string(),
      // Null when the server's follow-up ticket read failed; the accept itself went through.
      booking_id: z.string().nullable(),
    }),
    z.object({ status: z.literal('declined') }),
  ])
  .transform((b): RespondResult =>
    b.status === 'accepted'
      ? {
          status: 'accepted',
          ticketId: b.ticket_id,
          ...(b.booking_id === null ? {} : { bookingId: b.booking_id }),
        }
      : { status: 'declined' },
  );
