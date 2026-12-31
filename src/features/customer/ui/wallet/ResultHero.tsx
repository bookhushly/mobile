import type { LucideIcon } from 'lucide-react-native';
import { useContext } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import type { Activity } from '@/features/customer/schemas/balance';
import { WalletPhoto } from '@/features/customer/ui/wallet/BalanceHeader';
import { formatNaira } from '@/shared/lib/formatNaira';
import { borderWidth, color, layout, radius, space } from '@/shared/theme';
import { Icon, Skeleton, Text, useWide } from '@/shared/ui';
import { FocusStatusBar } from '@/shared/ui/FocusStatusBar';

const MARK = 72;

type Props = {
  icon: LucideIcon;
  good: boolean;
  heading: string;
  amount: number;
  /** The newest photo in the wallet is behind it. */
  entries: readonly Activity[];
};

/** How something with their money ended: a mark, the words and the amount. */
export function ResultHero({ icon, good, heading, amount, entries }: Props) {
  const insets = useContext(SafeAreaInsetsContext) ?? { top: 0 };
  const gutter = useWide() ? layout.tabletGutter : layout.phoneGutter;
  return (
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
          as={icon}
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
          {formatNaira(amount)}
        </Text>
      </View>
    </View>
  );
}

/** `value` undefined: still being read. */
export function ResultRow({ label, value }: { label: string; value: string | undefined }) {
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
