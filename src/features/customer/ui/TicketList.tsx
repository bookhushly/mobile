import { View } from 'react-native';

import { admittedLine, type TicketView } from '@/features/customer/domain/tickets';
import { sentLine, waitingLine } from '@/features/customer/ui/actionText';
import type { IsoDate } from '@/shared/lib/lagosDay';
import { Button, ListRow, SectionHeader, Stack, StatusPill, Text } from '@/shared/ui';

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
  onCancelSend?: (t: TicketView) => void;
};

function awayLine(t: TicketView): string | null {
  if (t.away === null) return null;
  return t.away.state === 'sent' ? sentLine(t.away.to) : waitingLine(t.away.to);
}

// C6: one row per ticket, "Valid" or "Admitted at 7:42 pm" (the viewer's wording), with the seat.
// A ticket on its way to a friend says so and can be taken back; a given-away one reads "Sent".
export function TicketList({ tickets, today, canSend, onSend, onCancelSend }: Props) {
  if (tickets.length === 0) return null;
  return (
    <View>
      <SectionHeader label="Tickets" count={tickets.length} />
      {tickets.map((t) => {
        const status = ticketStatus(t, today);
        const title = `Ticket ${String(t.index)} · ${t.type}`;
        const seat = t.seat === null ? undefined : `Seat ${t.seat}`;
        const away = awayLine(t);
        const send = t.away === null && canSend?.(t) === true && onSend !== undefined;
        const cancel = t.away?.state === 'pending' && onCancelSend !== undefined;
        return (
          <ListRow
            key={t.id}
            title={title}
            subtitle={seat}
            accessibilityLabel={[title, seat, status, away].filter(Boolean).join(', ')}
            groupAccessibility={!send && !cancel}
            trailing={
              <StatusPill
                tone={t.admittedAt === null && t.away?.state !== 'sent' ? 'success' : 'neutral'}
                label={status}
                size="sm"
              />
            }
            note={
              away !== null || send ? (
                <Stack gap="s2">
                  {away !== null ? (
                    <Text variant="bodySm" tone="textSecondary">
                      {away}
                    </Text>
                  ) : null}
                  {send ? (
                    <Button
                      variant="secondary"
                      label="Send to a friend"
                      accessibilityLabel={`Send ${title} to a friend`}
                      onPress={() => {
                        onSend(t);
                      }}
                    />
                  ) : null}
                  {cancel ? (
                    <Button
                      variant="secondary"
                      label="Cancel send"
                      accessibilityLabel="Cancel send"
                      onPress={() => {
                        onCancelSend(t);
                      }}
                    />
                  ) : null}
                </Stack>
              ) : undefined
            }
          />
        );
      })}
    </View>
  );
}
