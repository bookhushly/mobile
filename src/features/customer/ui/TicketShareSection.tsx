import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { canSendTicket, ticketsOf, type TicketView } from '@/features/customer/domain/tickets';
import { customerKeys } from '@/features/customer/hooks/customerKeys';
import { unsettled } from '@/features/customer/hooks/unsettled';
import {
  useCancelShare,
  useOutgoingShares,
  useShareTicket,
  useSharingAvailable,
} from '@/features/customer/hooks/useTicketShares';
import type { EventBookingRow } from '@/features/customer/schemas/bookings';
import type { ProfileRow } from '@/features/customer/schemas/profile';
import { cancelShareNotice } from '@/features/customer/ui/actionText';
import { ShareTicketSheet } from '@/features/customer/ui/ShareTicketSheet';
import { TicketList } from '@/features/customer/ui/TicketList';
import { eventWhen } from '@/features/customer/domain/detailText';
import { fromEvent } from '@/features/customer/domain/myBookings';
import { clock } from '@/shared/api/instance';
import type { IsoDate } from '@/shared/lib/lagosDay';
import { Banner, Button, Stack } from '@/shared/ui';

type Props = {
  userId: string;
  /** The session email (a send never goes to it). */
  email: string;
  row: EventBookingRow;
  today: IsoDate;
  /** A booking a friend sent me: its tickets are never sent on or managed. */
  received?: boolean;
};

/** The sheet for one ticket: its own hooks, so a lost answer is latched under that ticket. */
function SendSheet({
  userId,
  ticket,
  row,
  today,
  ownEmails,
  onClose,
}: {
  userId: string;
  ticket: TicketView;
  row: EventBookingRow;
  today: IsoDate;
  ownEmails: readonly string[];
  onClose: () => void;
}) {
  const share = useShareTicket(userId, ticket.id);
  const b = fromEvent(row, today);
  const latch = unsettled.get(userId, 'event', ticket.id);
  return (
    <ShareTicketSheet
      visible
      ticketLabel={`Ticket ${String(ticket.index)} · ${ticket.type}`}
      title={b.title ?? 'Event'}
      when={eventWhen(b.start, b.end, b.time)}
      ownEmails={ownEmails}
      state={share.state}
      unsettled={latch?.action === 'share' ? latch : null}
      onSend={(to) => {
        void share.send(to);
      }}
      onRecheck={() => {
        void share.recheck();
      }}
      onReset={share.reset}
      onClose={onClose}
    />
  );
}

/**
 * One pending ticket's "Cancel send". It owns the hook (like the send sheet), so the DELETE goes
 * out from each tap, is single-flight while it runs, and can be tried again after a failure.
 */
function CancelSend({ userId, ticket }: { userId: string; ticket: TicketView }) {
  const { state, cancel } = useCancelShare(userId, ticket.id);
  const working = state.kind === 'sending' || state.kind === 'checking';
  const failed =
    state.kind === 'idle' ||
    state.kind === 'sending' ||
    state.kind === 'checking' ||
    state.kind === 'done'
      ? null
      : cancelShareNotice(state);
  return (
    <Stack gap="s2">
      <Button
        variant="secondary"
        label="Cancel send"
        accessibilityLabel={`Cancel send of Ticket ${String(ticket.index)} · ${ticket.type}`}
        loading={working}
        disabled={working}
        onPress={() => {
          void cancel();
        }}
      />
      {failed === null ? null : (
        <Banner tone={failed.tone} message={failed.message} testID="cancel-send-notice" />
      )}
    </Stack>
  );
}

// C12 event tickets with "Send to a friend": the list, the one open sheet, and a cancel notice.
export function TicketShareSection({ userId, email, row, today, received = false }: Props) {
  const qc = useQueryClient();
  const outgoing = useOutgoingShares(userId);
  const available = useSharingAvailable(userId);
  const [sending, setSending] = useState<TicketView | null>(null);

  const tickets = ticketsOf(row, outgoing.data ?? []);
  const start = { date: row.listing?.event_date ?? null, time: row.listing?.event_time ?? null };
  const nowMs = clock.serverNow();
  const profile = qc.getQueryData<ProfileRow | null>(customerKeys.profile(userId));
  const ownEmails = [email, profile?.email ?? ''].filter((e) => e !== '');

  return (
    <Stack gap="s3">
      <TicketList
        tickets={tickets}
        today={today}
        canSend={(ticket) => canSendTicket({ ticket, available, received, start, nowMs })}
        onSend={setSending}
        cancelAction={(t) => <CancelSend userId={userId} ticket={t} />}
      />
      {sending !== null ? (
        <SendSheet
          key={sending.id}
          userId={userId}
          ticket={sending}
          row={row}
          today={today}
          ownEmails={ownEmails}
          onClose={() => {
            setSending(null);
          }}
        />
      ) : null}
    </Stack>
  );
}
