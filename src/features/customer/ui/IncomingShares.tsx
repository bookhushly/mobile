import { useEffect, useState } from 'react';

import type { ActionState } from '@/features/customer/hooks/actionState';
import {
  useIncomingShares,
  useRespondShare,
  type RespondDone,
} from '@/features/customer/hooks/useTicketShares';
import type { TicketShare } from '@/features/customer/schemas/ticketShares';
import { respondNotice } from '@/features/customer/ui/actionText';
import { RateLimitWait } from '@/features/customer/ui/RateLimitWait';
import { isIsoDate, shortDate } from '@/shared/lib/lagosDay';
import { Banner, Box, Button, Inline, Spinner, Stack, Text } from '@/shared/ui';

type Props = {
  userId: string;
  /** The request a tapped push or notification named: shown with the selected wash. */
  highlightId: string | null;
};

/** "Ada sent you a ticket for Afrobeats night". */
export function requestLine(s: TicketShare): string {
  return `${s.fromName?.trim() || 'A friend'} sent you a ticket for ${s.event.title?.trim() || 'an event'}`;
}

function detailLine(s: TicketShare): string {
  const day = s.event.eventDate?.slice(0, 10);
  const when = day !== undefined && isIsoDate(day) ? shortDate(day) : null;
  const seat = s.ticket.seat === null ? null : `Seat ${s.ticket.seat}`;
  return [`Ticket ${String(s.ticket.index)} · ${s.ticket.type}`, seat, when]
    .filter((p): p is string => p !== null)
    .join(' · ');
}

// Tickets friends sent me, at the top of Bookings. Nothing when there are none, or while the
// server's sharing switch is off (the list answers 404).
export function IncomingShares({ userId, highlightId }: Props) {
  const pending = useIncomingShares(userId);
  // A request I just answered leaves the server's list at once; it stays here with its result.
  const [answered, setAnswered] = useState<readonly TicketShare[]>([]);
  const rows = [...pending, ...answered.filter((a) => !pending.some((p) => p.id === a.id))];
  if (rows.length === 0) return null;
  return (
    <Stack gap="s3" testID="incoming-shares">
      {rows.map((s) => (
        <IncomingShareRow
          key={s.id}
          userId={userId}
          share={s}
          highlighted={s.id === highlightId}
          onAnswered={() => {
            setAnswered((prev) => (prev.some((a) => a.id === s.id) ? prev : [...prev, s]));
          }}
        />
      ))}
    </Stack>
  );
}

function IncomingShareRow({
  userId,
  share,
  highlighted,
  onAnswered,
}: {
  userId: string;
  share: TicketShare;
  highlighted: boolean;
  onAnswered: () => void;
}) {
  const r = useRespondShare(userId, share.id);
  const { state } = r;
  // Kept from the moment an answer starts, so a poll that no longer lists the request (the accept
  // landed) can't remove the row before it shows its result.
  const answering = state.kind !== 'idle';
  useEffect(() => {
    if (answering) onAnswered();
    // Once per start; the parent's callback changes identity every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [answering]);
  const busy = state.kind === 'sending' || state.kind === 'checking';
  const unsure = state.kind === 'uncertain' || state.kind === 'checking';
  const closed = state.kind === 'refused' && state.reason === 'sharingClosed';
  const canAnswer =
    state.kind === 'idle' ||
    state.kind === 'sending' ||
    state.kind === 'notDone' ||
    state.kind === 'rateLimited';
  return (
    <Box
      testID={`incoming-share-${share.id}`}
      bg={highlighted ? 'selectedWash' : 'surface'}
      rounded="r4"
      border
      p="s5"
      gap="s3"
    >
      <Text variant="label" accessibilityRole="header">
        {requestLine(share)}
      </Text>
      <Text variant="bodySm" tone="textSecondary">
        {detailLine(share)}
      </Text>
      <Result state={state} />
      {state.kind === 'done' ? null : unsure ? (
        <Button
          variant="secondary"
          label="Check again"
          loading={state.kind === 'checking'}
          onPress={() => {
            void r.recheck();
          }}
        />
      ) : canAnswer || closed ? (
        <Inline gap="s3">
          {closed ? null : (
            <Box flex={1}>
              <Button
                label="Accept"
                loading={state.kind === 'sending'}
                onPress={() => {
                  void r.accept();
                }}
              />
            </Box>
          )}
          <Box flex={1}>
            <Button
              variant="secondary"
              label="Decline"
              disabled={busy}
              onPress={() => {
                void r.decline();
              }}
            />
          </Box>
        </Inline>
      ) : null}
    </Box>
  );
}

function Result({ state }: { state: ActionState<RespondDone> }) {
  if (state.kind === 'done') {
    return (
      <Banner
        tone="success"
        message={state.value === 'accepted' ? 'Added to your tickets' : 'Declined'}
        testID="respond-done"
      />
    );
  }
  if (state.kind === 'checking') {
    return (
      <Inline gap="s2">
        <Spinner tone="textSecondary" />
        <Text variant="bodySm" tone="textSecondary" accessibilityLiveRegion="polite">
          Checking your answer…
        </Text>
      </Inline>
    );
  }
  if (
    state.kind === 'uncertain' ||
    state.kind === 'notDone' ||
    state.kind === 'refused' ||
    state.kind === 'rateLimited' ||
    state.kind === 'signedOut'
  ) {
    const n = respondNotice(state);
    return (
      <>
        <Banner tone={n.tone} message={n.message} testID="respond-notice" />
        {state.kind === 'rateLimited' ? (
          <RateLimitWait retryAfterSec={state.retryAfterSec} />
        ) : null}
      </>
    );
  }
  return null;
}
