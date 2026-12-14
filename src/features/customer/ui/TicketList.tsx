import type { ReactNode } from 'react';
import { View } from 'react-native';

import { admittedLine, type TicketView } from '@/features/customer/domain/tickets';
import {
  SEND_TO_FRIEND,
  sentLine,
  ticketLabel,
  waitingLine,
} from '@/features/customer/ui/actionText';
import type { IsoDate } from '@/shared/lib/lagosDay';
import { Button, ListRow, SectionHeader, StatusPill, Text } from '@/shared/ui';

function ticketStatus(t: TicketView, today: IsoDate): string {
  if (t.away?.state === 'sent') return 'Sent';
  return t.admittedAt === null ? 'Valid' : admittedLine(t.admittedAt, today);
}

type Props = {
  tickets: readonly TicketView[];
  today: IsoDate;
  /** True when this ticket can be sent to a friend now (sharing on, mine, unused, before the cutoff). */
  canSend?: (t: TicketView) => boolean;
  onSend?: (t: TicketView) => void;
  /** The control that takes a pending send back (it owns its own request state). */
  cancelAction?: (t: TicketView) => ReactNode;
};

function awayLine(t: TicketView): string | null {
  if (t.away === null) return null;
  return t.away.state === 'sent' ? sentLine(t.away.to) : waitingLine(t.away.to);
}

// C6: one row per ticket, "Valid" or "Admitted at 7:42 pm" (the viewer's wording), with the seat.
// A ticket on its way to a friend says so and can be taken back; a given-away one reads "Sent".
export function TicketList({ tickets, today, canSend, onSend, cancelAction }: Props) {
  if (tickets.length === 0) return null;
  return (
    <View>
      <SectionHeader label="Tickets" count={tickets.length} />
      {tickets.map((t) => {
        const status = ticketStatus(t, today);
        const title = ticketLabel(t.index, t.type);
        const seat = t.seat === null ? undefined : `Seat ${t.seat}`;
        const away = awayLine(t);
        const send = t.away === null && canSend?.(t) === true && onSend !== undefined;
        const cancel = t.away?.state === 'pending' && cancelAction !== undefined;
        return (
          <ListRow
            key={t.id}
            title={title}
            subtitle={seat}
            accessibilityLabel={[title, seat, status, away].filter(Boolean).join(', ')}
            trailing={
              <StatusPill
                tone={t.admittedAt === null && t.away?.state !== 'sent' ? 'success' : 'neutral'}
                label={status}
                size="sm"
              />
            }
            note={
              away === null ? undefined : (
                <Text variant="bodySm" tone="textSecondary">
                  {away}
                </Text>
              )
            }
            // Controls stay outside the row's accessible text, so VoiceOver can focus them.
            actions={
              send ? (
                <Button
                  variant="secondary"
                  label={SEND_TO_FRIEND}
                  accessibilityLabel={`Send ${title} to a friend`}
                  onPress={() => {
                    onSend(t);
                  }}
                />
              ) : cancel ? (
                cancelAction(t)
              ) : undefined
            }
          />
        );
      })}
    </View>
  );
}
