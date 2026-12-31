import { ChevronRight } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { isVip, ticketCap } from '@/features/customer/domain/checkout/ticketPicks';
import { plainText } from '@/features/customer/domain/plainText';
import type { EventDetail } from '@/features/customer/schemas/listings';
import { HowManySheet } from '@/features/customer/ui/checkout/HowManySheet';
import { MAX_TICKETS_LINE } from '@/features/customer/ui/checkout/selectWords';
import { TicketCard } from '@/features/customer/ui/checkout/TicketCard';
import { space } from '@/shared/theme';
import { announce, Icon, ListRow, Text } from '@/shared/ui';

/** Past this, tapping + is a chore: the page offers to type the number. */
const MANY = 10;

export type TicketLine = {
  name: string;
  price: number;
  description: string | null;
  /** null: no count is kept, only the per-booking cap applies. */
  remaining: number | null;
  maxPerOrder: number | null;
};

/** The web's key for an event with no packages; the server prices it at the listing's price. */
const STANDARD = 'Standard Ticket';

/** Server prices (`price`, never the early bird: the create route charges `price`). */
export function ticketLinesOf(e: EventDetail): TicketLine[] {
  if (e.ticket_packages.length === 0) {
    const counted = (e.total_tickets ?? 0) > 0 || (e.remaining_tickets ?? 0) > 0;
    return [
      {
        name: STANDARD,
        price: Math.max(0, e.price ?? 0),
        description: null,
        remaining: counted ? (e.remaining_tickets ?? 0) : null,
        maxPerOrder: null,
      },
    ];
  }
  return e.ticket_packages.map((p) => ({
    name: p.name,
    price: Math.max(0, p.price),
    description: plainText(p.description ?? null),
    // The server's stock check reads `remaining ?? total`.
    remaining: p.remaining ?? p.total ?? 0,
    maxPerOrder: p.max_per_order ?? null,
  }));
}

type Props = {
  lines: TicketLine[];
  qty: Record<string, number>;
  /** Tickets chosen across every line. */
  total: number;
  threshold: number;
  /** The event can't be booked now: no counting. */
  closed: boolean;
  firstName: string | null;
  /** "Lagos Jazz Night, Thu 31 Dec, 7:00 pm". */
  about: string;
  onQty: (name: string, n: number) => void;
};

type Asking = { line: TicketLine; key: number; open: boolean };

const capOf = (l: TicketLine, chosen: number, total: number) =>
  ticketCap({ remaining: l.remaining, maxPerOrder: l.maxPerOrder, chosen, total });

// Choose tickets B (owner, 2026-12-26): each type is a ticket with a stub to count on; tapping the
// count, or "Buying more than 10?", asks how many. "{n} left" only at or below the organiser's
// threshold; the 20-ticket cap is said up front (P18).
export function EventTickets({
  lines,
  qty,
  total,
  threshold,
  closed,
  firstName,
  about,
  onQty,
}: Props) {
  const [asking, setAsking] = useState<Asking | null>(null);
  const chosenOf = (l: TicketLine) => qty[l.name] ?? 0;
  const ask = (line: TicketLine) => {
    // A new key each time: the sheet starts from the count on the page.
    setAsking((a) => ({ line, key: (a?.key ?? 0) + 1, open: true }));
  };
  const open = closed ? [] : lines.filter((l) => l.remaining === null || l.remaining > 0);
  // Many tickets are usually of the type they already started on.
  const many = open
    .filter((l) => capOf(l, chosenOf(l), total) > MANY)
    .sort((a, b) => chosenOf(b) - chosenOf(a))[0];
  return (
    <View testID="tickets" style={{ gap: space.s5 }}>
      <View style={{ gap: space.s2 }}>
        <Text variant="title" accessibilityRole="header">
          {firstName === null
            ? 'How many of you are going?'
            : `How many of you are going, ${firstName}?`}
        </Text>
        <Text variant="bodySm" tone="textSecondary">
          {about}
        </Text>
      </View>
      {lines.map((l, i) => {
        const soldOut = l.remaining !== null && l.remaining <= 0;
        const low = l.remaining !== null && !soldOut && l.remaining <= threshold;
        const value = chosenOf(l);
        return (
          <TicketCard
            key={`${String(i)}:${l.name}`}
            name={l.name}
            price={l.price}
            description={l.description}
            stock={soldOut ? 'Sold out' : low && !closed ? `${String(l.remaining)} left` : null}
            vip={isVip(l.name) && !soldOut && !closed}
            // Sold out while they were choosing: they can still take it off.
            count={
              closed || (soldOut && value === 0) ? null : { value, max: capOf(l, value, total) }
            }
            onChange={(n) => {
              onQty(l.name, n);
              announce(`${l.name}, ${String(n)} chosen`);
            }}
            onAsk={() => {
              ask(l);
            }}
          />
        );
      })}
      {many === undefined ? (
        <Text variant="bodySm" tone="textSecondary" testID="max-tickets">
          {MAX_TICKETS_LINE}
        </Text>
      ) : (
        <ListRow
          title={`Buying more than ${String(MANY)}?`}
          subtitle={MAX_TICKETS_LINE}
          trailing={<Icon as={ChevronRight} size="md" tone="textMuted" />}
          onPress={() => {
            ask(many);
          }}
          testID="max-tickets"
        />
      )}
      {asking === null ? null : (
        <HowManySheet
          key={asking.key}
          visible={asking.open}
          name={asking.line.name}
          price={asking.line.price}
          value={chosenOf(asking.line)}
          max={capOf(asking.line, chosenOf(asking.line), total)}
          firstName={firstName}
          onClose={() => {
            setAsking({ ...asking, open: false });
          }}
          onDone={(n) => {
            onQty(asking.line.name, n);
            setAsking({ ...asking, open: false });
          }}
        />
      )}
    </View>
  );
}
