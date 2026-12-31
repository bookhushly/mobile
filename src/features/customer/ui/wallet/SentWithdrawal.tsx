import { Check, RotateCcw } from 'lucide-react-native';
import { useEffect } from 'react';
import { View } from 'react-native';

import { placeName, sentView } from '@/features/customer/domain/balance/withdraw';
import type { Sent } from '@/features/customer/hooks/useWithdraw';
import type { Activity } from '@/features/customer/schemas/balance';
import { ResultHero, ResultRow } from '@/features/customer/ui/wallet/ResultHero';
import { Steps } from '@/features/customer/ui/wallet/StateCard';
import { formatNaira } from '@/shared/lib/formatNaira';
import { successHaptic } from '@/shared/platform/haptics';
import { space } from '@/shared/theme';
import { Button, Screen, Text, useAnnounce } from '@/shared/ui';

type Props = {
  sent: Sent;
  name: string | null;
  entries: readonly Activity[];
  /** What is in the wallet now. Undefined while it is read, null when it can't be. */
  left: number | null | undefined;
  now: number;
  onDone: () => void;
  onDetails: () => void;
};

/** What the server answered, never before it has. */
export function SentWithdrawal({ sent, name, entries, left, now, onDone, onDetails }: Props) {
  const { heading, line, steps, good } = sentView(sent, { name, now, earlier: sent.earlier });
  const [only] = sent.parts;
  useAnnounce(`${heading}. ${formatNaira(sent.amount)}`, true);
  useEffect(() => {
    if (good) successHaptic();
  }, [good]);
  return (
    <Screen
      scroll
      overlayHeader
      footer={
        <>
          <Button label="Done" onPress={onDone} />
          <Button variant="tonal" label="See the details" onPress={onDetails} />
        </>
      }
    >
      <ResultHero
        icon={good ? Check : RotateCcw}
        good={good}
        heading={heading}
        amount={sent.amount}
        entries={entries}
      />
      <View>
        {sent.parts.length === 1 && only !== undefined ? (
          <ResultRow label="To" value={placeName(only)} />
        ) : (
          sent.parts.map((p, i) => (
            <ResultRow key={i} label={placeName(p)} value={formatNaira(p.amount)} />
          ))
        )}
        {left === null ? null : (
          <ResultRow
            label="Left in your wallet"
            value={left === undefined ? undefined : formatNaira(left)}
          />
        )}
      </View>
      <View style={{ gap: space.s5 }}>
        <View>
          <Text variant="bodyStrong" accessibilityRole="header">
            Where your money is
          </Text>
          <Text variant="bodySm" tone="textSecondary">
            {line}
          </Text>
        </View>
        {steps.length === 0 ? null : <Steps steps={steps} />}
      </View>
    </Screen>
  );
}
