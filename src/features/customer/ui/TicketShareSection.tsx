import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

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
import { Banner, Stack } from '@/shared/ui';

type Props = {
  userId: string;
  /** The session email (a send never goes to it). */
  email: string;
  row: EventBookingRow;
  today: IsoDate;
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
 * One ticket's "Cancel send": mounted when the person taps it, it sends the DELETE once (the
 * hook is per ticket, like the send sheet's) and shows why when it didn't happen.
 */
function CancelSend({
  userId,
  ticketId,
  onDone,
}: {
  userId: string;
  ticketId: string;
  /** The section's state setter (stable): called with null once the send is cancelled. */
  onDone: (open: null) => void;
}) {
  const { state, cancel } = useCancelShare(userId, ticketId);
  useEffect(() => {
    // A one-shot action on mount, single-flight in the hook (a double mount is ignored).
    void cancel().then((o) => {
      if (o?.kind === 'done') onDone(null);
    });
  }, [cancel, onDone]);
  if (state.kind === 'idle' || state.kind === 'sending' || state.kind === 'checking') return null;
  if (state.kind === 'done') return null;
  const n = cancelShareNotice(state);
  return <Banner tone={n.tone} message={n.message} testID="cancel-send-notice" />;
}

// C12 event tickets with "Send to a friend": the list, the one open sheet, and a cancel notice.
export function TicketShareSection({ userId, email, row, today }: Props) {
  const qc = useQueryClient();
  const outgoing = useOutgoingShares(userId);
  const available = useSharingAvailable(userId);
  const [sending, setSending] = useState<TicketView | null>(null);
  const [cancelling, setCancelling] = useState<string | null>(null);

  const tickets = ticketsOf(row, outgoing.data ?? []);
  const startsAt = row.listing?.event_time ?? row.listing?.event_date ?? null;
  const nowMs = clock.serverNow();
  const profile = qc.getQueryData<ProfileRow | null>(customerKeys.profile(userId));
  const ownEmails = [email, profile?.email ?? ''].filter((e) => e !== '');

  return (
    <Stack gap="s3">
      <TicketList
        tickets={tickets}
        today={today}
        canSend={(ticket) => canSendTicket({ ticket, available, received: false, startsAt, nowMs })}
        onSend={setSending}
        onCancelSend={(t) => {
          setCancelling(t.id);
        }}
      />
      {cancelling !== null ? (
        <CancelSend key={cancelling} userId={userId} ticketId={cancelling} onDone={setCancelling} />
      ) : null}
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
