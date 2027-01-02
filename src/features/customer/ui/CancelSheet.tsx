import { useState, type ReactNode } from 'react';

import type { MoneyLine } from '@/features/customer/domain/bookingActions';
import type { BookingKind } from '@/features/customer/domain/myBookings';
import { refundPolicyText } from '@/features/customer/domain/refundPolicy';
import type { ActionState } from '@/features/customer/hooks/actionState';
import type { CancelDone } from '@/features/customer/hooks/useBookingActions';
import type { QuoteState } from '@/features/customer/hooks/useCancelQuote';
import type { CancelQuote } from '@/features/customer/schemas/actions';
import { ActionDone } from '@/features/customer/ui/ActionDone';
import {
  CANCEL_UNSURE,
  cancelNotice,
  cancelRefundLine,
  MONEY_LINE,
  QUOTE_FAILED,
  QUOTE_FAILED_UNPAID,
  quoteLine,
  type Notice,
} from '@/features/customer/ui/actionText';
import { BookingSummary } from '@/features/customer/ui/BookingSummary';
import { RateLimitWait } from '@/features/customer/ui/RateLimitWait';
import { Banner, Button, Inline, Sheet, Spinner, Stack, Text, useAnnounce } from '@/shared/ui';

type Props = {
  visible: boolean;
  kind: BookingKind;
  title: string;
  when: string;
  money: MoneyLine | null;
  paid: boolean;
  /** What the server says comes back. */
  quote: QuoteState;
  state: ActionState<CancelDone>;
  /** An earlier cancel's answer was lost: the sheet opens on "Check again". */
  unsettled: boolean;
  onCancel: () => void;
  onRetryQuote: () => void;
  onRecheck: () => void;
  onClose: () => void;
  onSeeWallet: () => void;
  /** iOS: the sheet has slid away. */
  onDismissed: () => void;
};

// Spec E5 (Airbnb / Tripadvisor): what is cancelled and the honest money line, "This can't be
// undone", then a destructive Cancel booking and Keep booking. The server decides. The exact refund
// comes first, and nothing can be cancelled until it is known.
export function CancelSheet(p: Props) {
  const { state } = p;
  // Final review I1: the refetch after a cancel flips payment to refunded, so the refund line
  // uses whether it was paid when the cancel was sent.
  const [paidAtSend, setPaidAtSend] = useState(p.paid);
  // The amount the person agreed to: on screen while the cancel is sent, and in the result.
  const [quoteAtSend, setQuoteAtSend] = useState<CancelQuote | null>(null);
  const [seen, setSeen] = useState(state.kind);
  if (seen !== state.kind) {
    setSeen(state.kind);
    if (state.kind === 'sending') setPaidAtSend(p.paid);
  }
  const busy = state.kind === 'sending' || state.kind === 'checking';
  const unsure = state.kind === 'uncertain' || (state.kind === 'idle' && p.unsettled);
  const quote: QuoteState =
    state.kind === 'sending' && quoteAtSend !== null
      ? { kind: 'ready', quote: quoteAtSend }
      : p.quote;
  // Less is due than was shown: nothing was cancelled, so the person can decide again.
  const refundChanged = state.kind === 'refused' && state.reason === 'refundChanged';
  const settled =
    state.kind === 'signedOut' || (state.kind === 'refused' && !refundChanged) ? state : null;
  const noAmount = quoteNotice(quote, p.paid);
  const notice: Notice | null = unsure
    ? { tone: 'neutral', message: CANCEL_UNSURE }
    : settled !== null
      ? cancelNotice(settled)
      : // No amount to look at: say why, before anything about the last try.
        (noAmount ??
        (state.kind === 'refused' || state.kind === 'rateLimited' || state.kind === 'notDone'
          ? cancelNotice(state)
          : null));
  const closed = settled !== null || quote.kind === 'refused' || quote.kind === 'signedOut';
  const wait = state.kind === 'rateLimited' ? state : quote.kind === 'rateLimited' ? quote : null;
  // Only with the amount on screen, or a server that refunds in full.
  const mayCancel = quote.kind === 'ready' || quote.kind === 'none';

  let body: ReactNode;
  let footer: ReactNode;
  if (state.kind === 'done') {
    // A cancel confirmed by re-reading has no refund result: no refund words then.
    body = (
      <ActionDone
        title="Booking cancelled"
        message={cancelRefundLine(state.value, paidAtSend, quoteAtSend)}
      />
    );
    footer =
      state.value?.refunded === true && state.value.refundTo === 'wallet' ? (
        <Stack gap="s3">
          <Button label="See your wallet" onPress={p.onSeeWallet} />
          <Button variant="secondary" label="Done" onPress={p.onClose} />
        </Stack>
      ) : (
        <Button label="Done" onPress={p.onClose} />
      );
  } else {
    body = (
      <Stack gap="s5">
        <BookingSummary title={p.title} when={p.when}>
          <Money quote={quote} paid={p.paid} money={p.money} kind={p.kind} />
        </BookingSummary>
        {closed ? null : <Text variant="bodyStrong">This can’t be undone.</Text>}
        {state.kind === 'checking' ? (
          <Inline gap="s2">
            <Spinner tone="textSecondary" />
            <Text variant="bodySm" tone="textSecondary" accessibilityLiveRegion="polite">
              Checking your booking…
            </Text>
          </Inline>
        ) : null}
        {notice !== null ? (
          <Banner tone={notice.tone} message={notice.message} testID="cancel-notice" />
        ) : null}
        {wait !== null ? <RateLimitWait retryAfterSec={wait.retryAfterSec} /> : null}
      </Stack>
    );
    if (unsure || state.kind === 'checking') {
      footer = (
        <Button label="Check again" loading={state.kind === 'checking'} onPress={p.onRecheck} />
      );
    } else if (closed) {
      footer = <Button variant="secondary" label="Back to booking" onPress={p.onClose} />;
    } else {
      footer = (
        <Stack gap="s3">
          {quote.kind === 'failed' || quote.kind === 'rateLimited' ? (
            <Button label="Try again" onPress={p.onRetryQuote} />
          ) : (
            <Button
              variant="destructive"
              label="Cancel booking"
              loading={state.kind === 'sending'}
              disabled={!mayCancel}
              onPress={() => {
                setQuoteAtSend(quote.kind === 'ready' ? quote.quote : null);
                p.onCancel();
              }}
            />
          )}
          <Button variant="secondary" label="Keep booking" disabled={busy} onPress={p.onClose} />
        </Stack>
      );
    }
  }

  return (
    <Sheet
      visible={p.visible}
      title="Cancel booking"
      onClose={p.onClose}
      onDismissed={p.onDismissed}
      closeDisabled={busy}
      footer={footer}
      scroll
      testID="cancel-sheet"
    >
      {body}
    </Sheet>
  );
}

/** Why there is no amount to show; null while there is one, or none is needed. */
function quoteNotice(q: QuoteState, paid: boolean): Notice | null {
  switch (q.kind) {
    case 'refused':
    case 'signedOut':
    case 'rateLimited':
      return cancelNotice(q);
    case 'failed':
      return { tone: 'neutral', message: paid ? QUOTE_FAILED : QUOTE_FAILED_UNPAID };
    case 'off':
    case 'none':
    case 'loading':
    case 'ready':
      return null;
  }
}

function Money({
  quote,
  paid,
  money,
  kind,
}: {
  quote: QuoteState;
  paid: boolean;
  money: MoneyLine | null;
  kind: BookingKind;
}) {
  const line = quote.kind === 'ready' ? quoteLine(quote.quote, money) : null;
  useAnnounce(line);
  switch (quote.kind) {
    case 'off':
      // A lost answer is being checked: by now the money may have gone back, so nothing is said.
      return null;
    case 'none':
      return money === null ? null : <Text variant="bodyStrong">{MONEY_LINE[money]}</Text>;
    case 'loading':
      return (
        <Inline gap="s2">
          <Spinner tone="textSecondary" />
          <Text variant="bodySm" tone="textSecondary" accessibilityLiveRegion="polite">
            {paid ? 'Working out your refund…' : 'Checking your booking…'}
          </Text>
        </Inline>
      );
    case 'ready': {
      if (line === null) return null;
      // The policy only explains money that is kept.
      const policy =
        quote.quote.refund < quote.quote.paid ? refundPolicyText(quote.quote.policy, kind) : null;
      return (
        <Stack gap="s2">
          <Text variant="bodyStrong" accessibilityLiveRegion="polite">
            {line}
          </Text>
          {policy !== null ? (
            <Text variant="bodySm" tone="textSecondary">
              {policy}
            </Text>
          ) : null}
        </Stack>
      );
    }
    case 'refused':
    case 'signedOut':
    case 'rateLimited':
    case 'failed':
      return null;
  }
}
