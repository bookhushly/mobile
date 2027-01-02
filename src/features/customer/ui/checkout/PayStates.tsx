import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';

import type { PayWordsState } from '@/features/customer/domain/checkout/payWords';
import { createFeedback } from '@/shared/platform/feedback';
import { space } from '@/shared/theme';
import { Button, TextLink } from '@/shared/ui';

export type PayStateKind = Exclude<PayWordsState, 'review' | 'startError'>;

type Props = {
  state: Exclude<PayStateKind, 'checking'>;
  /** An earlier payment may still land: a hold that ended leads to Bookings, not to paying again. */
  clearing?: boolean;
  /** Failed: back to Review, where Pay needs a fresh tap (A1d). */
  onTryAgain: () => void;
  onCheckAgain: () => void;
  onBookings: () => void;
  onStartAgain: () => void;
  /** Starting again asks the server about an earlier payment first; `held`: one is in the way. */
  startAgain: { checking: boolean; held: boolean };
  /** Sent back to their wallet: where they can see it. Null when it went elsewhere. */
  onWallet: (() => void) | null;
};

/** One main button for each state (the states rule), and Bookings where the answer may turn up. */
export function PayStateFooter({
  state,
  clearing = false,
  onTryAgain,
  onCheckAgain,
  onBookings,
  onStartAgain,
  startAgain,
  onWallet,
}: Props) {
  // Haptic only, never the gate's sounds (not loaded).
  const [feedback] = useState(createFeedback);
  // StrictMode (dev) runs mount effects twice; the ref keeps it to one buzz per failure.
  const buzzed = useRef<PayStateKind | null>(null);
  useEffect(() => {
    if (state !== 'failed' || buzzed.current === state) return;
    buzzed.current = state;
    feedback.cue('error');
  }, [state, feedback]);

  const main = {
    failed: { label: 'Try again', onPress: onTryAgain },
    unconfirmed: { label: 'Check again', onPress: onCheckAgain },
    stillChecking: { label: 'Check again', onPress: onCheckAgain },
    pendingElsewhere: { label: 'Check again', onPress: onCheckAgain },
    holdEnded: clearing
      ? { label: 'Go to Bookings', onPress: onBookings }
      : {
          label: startAgain.held ? 'Check again' : 'Start again',
          loading: startAgain.checking,
          onPress: onStartAgain,
        },
    cancelled: { label: 'Go to Bookings', onPress: onBookings },
    refunded:
      onWallet === null
        ? { label: 'Go to Bookings', onPress: onBookings }
        : { label: 'See my wallet', onPress: onWallet },
  }[state];
  const waiting = state === 'unconfirmed' || state === 'stillChecking' || state === 'failed';
  return (
    <View style={{ gap: space.s2 }} testID="pay-state-actions">
      <Button {...main} />
      {waiting ? (
        <View style={{ alignItems: 'center' }}>
          <TextLink label="Go to Bookings" onPress={onBookings} />
        </View>
      ) : null}
    </View>
  );
}
