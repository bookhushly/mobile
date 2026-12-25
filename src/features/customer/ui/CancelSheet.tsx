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
  quoteLine,
  type Notice,
} from '@/features/customer/ui/actionText';
import { BookingSummary } from '@/features/customer/ui/BookingSummary';
import { RateLimitWait } from '@/features/customer/ui/RateLimitWait';
import { Banner, Button, Inline, Sheet, Spinner, Stack, Text } from '@/shared/ui';

type Props = {
  visible: boolean;
  kind: BookingKind;
  title: string;
  when: string;
  money: MoneyLine;
  paid: boolean;
  /** What the server says comes back, for a paid booking. */
  quote: QuoteState;
  state: ActionState<CancelDone>;
  /** An earlier cancel's answer was lost: the sheet opens on "Check again". */
  unsettled: boolean;
  onCancel: () => void;
  onRetryQuote: () => void;
  onRecheck: () => void;
  onClose: () => void;
};

// Spec E5 (Airbnb / Tripadvisor): what is cancelled and the honest money line, "This can't be
// undone", then a destructive Cancel booking and Keep booking. The server decides. A paid booking
// shows the exact refund first, and can't be cancelled until it is known.
export function CancelSheet(p: Props) {
  const { state } = p;
  // Final review I1: the refetch after a cancel flips payment to refunded, so the refund line
  // uses whether it was paid when the cancel was sent.
  const [paidAtSend, setPaidAtSend] = useState(p.paid);
  const [quoteAtSend, setQuoteAtSend] = useState<CancelQuote | null>(null);
  const [seen, setSeen] = useState(state.kind);
  if (seen !== state.kind) {
    setSeen(state.kind);
    if (state.kind === 'sending') {
      setPaidAtSend(p.paid);
      setQuoteAtSend(p.quote.kind === 'ready' ? p.quote.quote : null);
    }
  }
  const busy = state.kind === 'sending' || state.kind === 'checking';
  const unsure = state.kind === 'uncertain' || (state.kind === 'idle' && p.unsettled);
  const notice: Notice | null = unsure
    ? { tone: 'neutral', message: CANCEL_UNSURE }
    : state.kind === 'refused' ||
        state.kind === 'rateLimited' ||
        state.kind === 'signedOut' ||
        state.kind === 'notDone'
      ? cancelNotice(state)
      : p.quote.kind === 'refused'
        ? cancelNotice(p.quote)
        : p.quote.kind === 'failed'
          ? { tone: 'neutral', message: QUOTE_FAILED }
          : null;
  // Less is due than was shown: nothing was cancelled, so the person can decide again.
  const closed =
    state.kind === 'signedOut' ||
    (state.kind === 'refused' && state.reason !== 'refundChanged') ||
    (p.quote.kind === 'refused' && state.kind !== 'sending');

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
    footer = <Button label="Done" onPress={p.onClose} />;
  } else {
    body = (
      <Stack gap="s5">
        <BookingSummary title={p.title} when={p.when}>
          <Money quote={p.quote} money={p.money} kind={p.kind} />
        </BookingSummary>
        <Text variant="bodyStrong">This can’t be undone.</Text>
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
        {state.kind === 'rateLimited' ? (
          <RateLimitWait retryAfterSec={state.retryAfterSec} />
        ) : null}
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
          {p.quote.kind === 'failed' ? (
            <Button label="Try again" onPress={p.onRetryQuote} />
          ) : (
            <Button
              variant="destructive"
              label="Cancel booking"
              loading={state.kind === 'sending'}
              disabled={p.quote.kind === 'loading'}
              onPress={p.onCancel}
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
      closeDisabled={busy}
      footer={footer}
      scroll
      testID="cancel-sheet"
    >
      {body}
    </Sheet>
  );
}

function Money({ quote, money, kind }: { quote: QuoteState; money: MoneyLine; kind: BookingKind }) {
  switch (quote.kind) {
    case 'none':
      return <Text variant="bodyStrong">{MONEY_LINE[money]}</Text>;
    case 'loading':
      return (
        <Inline gap="s2">
          <Spinner tone="textSecondary" />
          <Text variant="bodySm" tone="textSecondary" accessibilityLiveRegion="polite">
            Working out your refund…
          </Text>
        </Inline>
      );
    case 'ready': {
      // The policy only explains money that is kept.
      const policy =
        quote.quote.refund < quote.quote.paid ? refundPolicyText(quote.quote.policy, kind) : null;
      return (
        <Stack gap="s2">
          <Text variant="bodyStrong" accessibilityLiveRegion="polite">
            {quoteLine(quote.quote)}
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
    case 'failed':
      return null;
  }
}
