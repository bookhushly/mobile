import { Check, RotateCcw } from 'lucide-react-native';
import { useContext, useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import { placeName, sentView } from '@/features/customer/domain/balance/withdraw';
import type { Sent } from '@/features/customer/hooks/useWithdraw';
import type { Activity } from '@/features/customer/schemas/balance';
import { WalletPhoto } from '@/features/customer/ui/wallet/BalanceHeader';
import { Steps } from '@/features/customer/ui/wallet/StateCard';
import { formatNaira } from '@/shared/lib/formatNaira';
import { successHaptic } from '@/shared/platform/haptics';
import { borderWidth, color, layout, radius, space } from '@/shared/theme';
import { Button, Icon, Screen, Skeleton, Text, useAnnounce, useWide } from '@/shared/ui';
import { FocusStatusBar } from '@/shared/ui/FocusStatusBar';

const MARK = 72;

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

function Row({ label, value }: { label: string; value: string | undefined }) {
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: space.s5,
        minHeight: 56,
        paddingVertical: space.s3,
        borderBottomWidth: borderWidth.hairline,
        borderBottomColor: color.border,
      }}
    >
      <Text variant="body" tone="textMuted" style={{ flexShrink: 1 }}>
        {label}
      </Text>
      {value === undefined ? (
        <Skeleton height={20} width={80} />
      ) : (
        <Text variant="bodyStrong" align="right" tabular style={{ flexShrink: 1 }}>
          {value}
        </Text>
      )}
    </View>
  );
}

/** What the server answered, never before it has. */
export function SentWithdrawal({ sent, name, entries, left, now, onDone, onDetails }: Props) {
  const insets = useContext(SafeAreaInsetsContext) ?? { top: 0 };
  const gutter = useWide() ? layout.tabletGutter : layout.phoneGutter;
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
      <View
        style={{
          marginHorizontal: -gutter,
          paddingHorizontal: gutter,
          paddingTop: insets.top + space.s8,
          paddingBottom: space.s8,
          alignItems: 'center',
          gap: space.s5,
          backgroundColor: color.wallet.base,
          overflow: 'hidden',
        }}
      >
        <FocusStatusBar style="light" />
        <WalletPhoto entries={entries} />
        <View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, { backgroundColor: color.wallet.tint }]}
        />
        <View
          style={{
            width: MARK,
            height: MARK,
            borderRadius: radius.rFull,
            backgroundColor: color.surface,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Icon
            as={good ? Check : RotateCcw}
            size="lg"
            strokeWidth={3}
            color={good ? color.status.success.solid : color.status.warning.solid}
          />
        </View>
        <View>
          <Text variant="headline" tone="onInverse" align="center" accessibilityRole="header">
            {heading}
          </Text>
          <Text
            variant="displayLg"
            tone="onInverse"
            align="center"
            numberOfLines={1}
            shrinkToFit
            tabular
          >
            {formatNaira(sent.amount)}
          </Text>
        </View>
      </View>
      <View>
        {sent.parts.length === 1 && only !== undefined ? (
          <Row label="To" value={placeName(only)} />
        ) : (
          sent.parts.map((p, i) => (
            <Row key={i} label={placeName(p)} value={formatNaira(p.amount)} />
          ))
        )}
        {left === null ? null : (
          <Row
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
