import { useState, type ReactNode } from 'react';

import type { ActionState } from '@/features/customer/hooks/actionState';
import type { ShareDone } from '@/features/customer/hooks/useTicketShares';
import { ActionDone } from '@/features/customer/ui/ActionDone';
import { checkEmail } from '@/features/customer/ui/actionInput';
import {
  SEND_NOT_TAKEN,
  SEND_TO_FRIEND,
  SHARE_UNSURE,
  SHARING_CLOSED,
  sendReviewTitle,
  sentLine,
  sentWaitingTitle,
  shareNotice,
  type Notice,
} from '@/features/customer/ui/actionText';
import { BookingSummary } from '@/features/customer/ui/BookingSummary';
import { RateLimitWait } from '@/features/customer/ui/RateLimitWait';
import { EMAIL_MAX } from '@/features/customer/ui/TransferSheet';
import { Banner, Button, Inline, Input, Sheet, Spinner, Stack, Text } from '@/shared/ui';

type Props = {
  visible: boolean;
  /** "Ticket 2 · VIP". */
  ticketLabel: string;
  title: string;
  when: string;
  /** This user's emails (session, profile): never a recipient. */
  ownEmails: readonly string[];
  state: ActionState<ShareDone>;
  /** An earlier send's answer was lost: the address it went to (the sheet opens on "Check again"). */
  unsettled: { email: string | null } | null;
  onSend: (email: string) => void;
  onRecheck: () => void;
  /** Back to idle (leaving a refusal to fix the address). */
  onReset: () => void;
  onClose: () => void;
};

// Send one ticket to a friend: the email, a review step, then the violet Send. Modelled on the
// transfer sheet; unlike it, the ticket stays mine until they accept ("Waiting for … to accept").
export function ShareTicketSheet(p: Props) {
  const { state } = p;
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [email, setEmail] = useState<string | null>(null);
  const busy = state.kind === 'sending' || state.kind === 'checking';
  const unsure = state.kind === 'uncertain' || (state.kind === 'idle' && p.unsettled !== null);
  const sentTo = email ?? p.unsettled?.email ?? null;

  function close() {
    if (busy) return;
    setText('');
    setError(null);
    setEmail(null);
    p.onClose();
  }

  function next() {
    const r = checkEmail(text, p.ownEmails);
    if (!r.ok) {
      setError(r.error);
      return;
    }
    setError(null);
    setEmail(r.email);
  }

  // The re-read clears the latch, so keep its address: a "not sent" answer stays on the review.
  function recheck() {
    const latched = p.unsettled?.email ?? null;
    if (email === null && latched !== null) setEmail(latched);
    p.onRecheck();
  }

  function back() {
    if (busy) return;
    p.onReset();
    setEmail(null);
  }

  let body: ReactNode;
  let footer: ReactNode;
  if (state.kind === 'done' && state.value.ended === 'notTaken') {
    // The send ended without the friend taking it (declined, cancelled, expired): never "waiting".
    body = (
      <Stack gap="s5">
        <Text variant="titleLg" accessibilityRole="header" accessibilityLiveRegion="polite">
          Not taken
        </Text>
        <Banner tone="neutral" message={SEND_NOT_TAKEN} testID="share-notice" />
      </Stack>
    );
    footer = (
      <Stack gap="s3">
        <Button
          label="Send again"
          onPress={() => {
            const to = state.value.toEmail;
            p.onReset();
            setEmail(to === '' ? null : to);
          }}
        />
        <Button variant="secondary" label="Done" onPress={close} />
      </Stack>
    );
  } else if (state.kind === 'done') {
    const accepted = state.value.ended === 'accepted';
    const to = state.value.toEmail || (sentTo ?? '');
    body = accepted ? (
      <ActionDone title={sentLine(to)} message="They accepted it, so the ticket is now theirs." />
    ) : (
      <ActionDone
        title={sentWaitingTitle(to)}
        message="The ticket stays yours until they accept. You can cancel the send until then."
      />
    );
    footer = <Button variant="secondary" label="Done" onPress={close} />;
  } else if (unsure || sentTo !== null) {
    const notice: Notice | null = unsure
      ? { tone: 'neutral', message: SHARE_UNSURE }
      : state.kind === 'refused' ||
          state.kind === 'rateLimited' ||
          state.kind === 'signedOut' ||
          state.kind === 'notDone'
        ? shareNotice(state)
        : null;
    body = (
      <Stack gap="s5">
        <Text variant="titleLg" accessibilityRole="header">
          {sentTo === null ? 'Check before you send' : sendReviewTitle(sentTo)}
        </Text>
        <BookingSummary title={p.title} when={p.when} extra={p.ticketLabel} />
        <Text variant="body" tone="textSecondary">
          The ticket stays yours until they accept. You can cancel until then.
        </Text>
        {state.kind === 'checking' ? (
          <Inline gap="s2">
            <Spinner tone="textSecondary" />
            <Text variant="bodySm" tone="textSecondary" accessibilityLiveRegion="polite">
              Checking your sends…
            </Text>
          </Inline>
        ) : null}
        {notice !== null ? (
          <Banner tone={notice.tone} message={notice.message} testID="share-notice" />
        ) : null}
        {state.kind === 'rateLimited' ? (
          <RateLimitWait retryAfterSec={state.retryAfterSec} />
        ) : null}
      </Stack>
    );
    footer =
      unsure || state.kind === 'checking' ? (
        <Button label="Check again" loading={state.kind === 'checking'} onPress={recheck} />
      ) : (
        <Stack gap="s3">
          {state.kind === 'refused' || state.kind === 'signedOut' ? null : (
            <Button
              label="Send"
              loading={state.kind === 'sending'}
              onPress={() => {
                if (email !== null && !busy) p.onSend(email);
              }}
            />
          )}
          <Button variant="secondary" label="Back" disabled={busy} onPress={back} />
        </Stack>
      );
  } else {
    body = (
      <Stack gap="s5">
        <Text variant="body" tone="textSecondary">
          They’ll get the ticket by email and see it in their Bookhushly account once they accept.
        </Text>
        <Input
          label="Their email"
          value={text}
          onChangeText={(t) => {
            setText(t);
            if (error !== null) setError(null);
          }}
          onBlur={() => {
            if (text.trim() !== '') {
              const r = checkEmail(text, p.ownEmails);
              setError(r.ok ? null : r.error);
            }
          }}
          keyboardType="email-address"
          maxLength={EMAIL_MAX}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="off"
          returnKeyType="next"
          onSubmitEditing={next}
          error={error ?? undefined}
          testID="share-email"
        />
        <Text variant="bodySm" tone="textSecondary">
          {SHARING_CLOSED}
        </Text>
      </Stack>
    );
    footer = <Button label="Continue" disabled={text.trim() === ''} onPress={next} />;
  }

  return (
    <Sheet
      visible={p.visible}
      title={SEND_TO_FRIEND}
      onClose={close}
      closeDisabled={busy}
      footer={footer}
      scroll
      testID="share-sheet"
    >
      {body}
    </Sheet>
  );
}
