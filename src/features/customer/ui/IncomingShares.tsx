import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

import type { ActionState } from '@/features/customer/hooks/actionState';
import {
  useIncomingShares,
  useRespondShare,
  type RespondDone,
} from '@/features/customer/hooks/useTicketShares';
import type { TicketShare } from '@/features/customer/schemas/ticketShares';
import {
  INCOMING_FAILED,
  respondNotice,
  senderName,
  ticketLabel,
} from '@/features/customer/ui/actionText';
import { DeclineSheet } from '@/features/customer/ui/DeclineSheet';
import { RateLimitWait } from '@/features/customer/ui/RateLimitWait';
import { isIsoDate, shortDate } from '@/shared/lib/lagosDay';
import { Banner, Box, Button, Inline, SkeletonRows, Spinner, Stack, Text } from '@/shared/ui';

export const ACCEPTED = 'Added to your tickets';

type Props = {
  userId: string;
  /** The request a tapped push or notification named: shown with the selected wash. */
  highlightId: string | null;
  /** A ticket was just accepted: the page may be redrawn around this list, which forgets it. */
  onAccepted?: () => void;
};

/** "Ada sent you a ticket for Afrobeats night". */
export function requestLine(s: TicketShare): string {
  return `${senderName(s.fromName)} sent you a ticket for ${s.event.title?.trim() || 'an event'}`;
}

function detailLine(s: TicketShare): string {
  const day = s.event.eventDate?.slice(0, 10);
  const when = day !== undefined && isIsoDate(day) ? shortDate(day) : null;
  const seat = s.ticket.seat === null ? null : `Seat ${s.ticket.seat}`;
  return [ticketLabel(s.ticket.index, s.ticket.type), seat, when]
    .filter((p): p is string => p !== null)
    .join(' · ');
}

// Tickets friends sent me, at the top of Bookings. Nothing when there are none, or while the
// server's sharing switch is off (the list answers 404). A request a push named shows a placeholder
// while the list loads, and a neutral line if it can't be read (never a refusal).
export function IncomingShares({ userId, highlightId, onAccepted }: Props) {
  const incoming = useIncomingShares(userId);
  // A request I just answered leaves the server's list at once; it stays here with its result.
  const [answered, setAnswered] = useState<readonly TicketShare[]>([]);
  const rows = [
    ...incoming.pending,
    ...answered.filter((a) => !incoming.pending.some((p) => p.id === a.id)),
  ];
  const highlighted = rows.find((s) => s.id === highlightId);
  // Arriving from a push: say which request it is, not only show it.
  const announce = highlighted === undefined ? null : requestLine(highlighted);
  useEffect(() => {
    if (announce !== null) AccessibilityInfo.announceForAccessibility(announce);
  }, [announce]);
  if (rows.length === 0) {
    if (highlightId === null) return null;
    if (incoming.loading)
      return (
        <Box testID="incoming-share-loading" bg="surface" rounded="r4" border p="s5">
          <SkeletonRows count={2} />
        </Box>
      );
    if (incoming.failed)
      return <Banner tone="neutral" message={INCOMING_FAILED} testID="incoming-share-failed" />;
    return null;
  }
  // One violet Accept: the request the push named, else the first.
  const primaryId = highlighted?.id ?? rows[0]?.id;
  return (
    <Stack gap="s3" testID="incoming-shares">
      {rows.map((s) => (
        <IncomingShareRow
          key={s.id}
          userId={userId}
          share={s}
          highlighted={s.id === highlightId}
          primary={s.id === primaryId}
          onAccepted={onAccepted}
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
  primary,
  onAccepted,
  onAnswered,
}: {
  userId: string;
  share: TicketShare;
  highlighted: boolean;
  primary: boolean;
  onAccepted: (() => void) | undefined;
  onAnswered: () => void;
}) {
  const r = useRespondShare(userId, share.id);
  const [confirming, setConfirming] = useState(false);
  const { state } = r;
  // Kept from the moment an answer starts, so a poll that no longer lists the request (the accept
  // landed) can't remove the row before it shows its result.
  const answering = state.kind !== 'idle';
  useEffect(() => {
    if (answering) onAnswered();
    // Once per start; the parent's callback changes identity every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [answering]);
  const accepted = state.kind === 'done' && state.value === 'accepted';
  useEffect(() => {
    if (accepted) onAccepted?.();
    // Once per answer, as above.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accepted]);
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
      <Result state={state} sender={share.fromName} />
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
                variant={primary ? 'primary' : 'secondary'}
                label="Accept"
                testID={`accept-${share.id}`}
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
                setConfirming(true);
              }}
            />
          </Box>
        </Inline>
      ) : null}
      <DeclineSheet
        visible={confirming}
        fromName={share.fromName}
        onKeep={() => {
          setConfirming(false);
        }}
        onDecline={() => {
          setConfirming(false);
          void r.decline();
        }}
      />
    </Box>
  );
}

function Result({ state, sender }: { state: ActionState<RespondDone>; sender: string | null }) {
  if (state.kind === 'done') {
    return (
      <Banner
        tone={state.value === 'accepted' ? 'success' : 'neutral'}
        message={state.value === 'accepted' ? ACCEPTED : 'Declined'}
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
    const n = respondNotice(state, sender);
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
