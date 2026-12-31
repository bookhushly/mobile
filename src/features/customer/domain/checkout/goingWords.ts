import { eventIn } from '@/features/customer/domain/eventPage';

// After paying for an event (owner, 2026-12-26): the page is about going, not about the payment.

type When = Parameters<typeof eventIn>[0];

/** "Lagos Jazz Night is in 5 days"; the name alone when the day can't be said. */
export function goingLine(title: string, e: When | null, nowMs: number): string {
  const days = e === null ? null : eventIn(e, nowMs);
  if (days === null || title === '') return title;
  if (days === 'now') return `${title} is on now`;
  if (days === 0) return `${title} is today`;
  if (days === 1) return `${title} is tomorrow`;
  return `${title} is in ${String(days)} days`;
}

export type GoingTicket = { type: string; place: string };

/** Their first two tickets, for the picture: which kind, and "Ticket 1 of 4". */
export function goingTickets(
  tickets: readonly { ticket_type: string }[] | null,
  details: Readonly<Record<string, number>> | null,
): GoingTicket[] {
  // The tickets themselves may still be being made: what was bought says the same.
  const types =
    tickets !== null && tickets.length > 0
      ? tickets.map((t) => t.ticket_type)
      : Object.entries(details ?? {}).flatMap(([name, n]) =>
          Number.isInteger(n) && n > 0 ? Array.from({ length: Math.min(n, 500) }, () => name) : [],
        );
  const total = types.length;
  return types.slice(0, 2).map((type, i) => ({
    type,
    place: total === 1 ? 'Your ticket' : `Ticket ${String(i + 1)} of ${String(total)}`,
  }));
}
