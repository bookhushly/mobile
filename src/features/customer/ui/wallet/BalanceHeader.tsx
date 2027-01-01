import { Image } from 'expo-image';
import { ArrowLeft, Eye, EyeOff } from 'lucide-react-native';
import { useContext, type ReactNode } from 'react';
import { PixelRatio, Platform, StyleSheet, useWindowDimensions, View } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import { thumbnailUrl } from '@/features/customer/domain/thumbnail';
import type { Activity } from '@/features/customer/schemas/balance';
import { CountedNaira } from '@/features/customer/ui/wallet/CountedNaira';
import { color, layout, radius, space } from '@/shared/theme';
import { IconButton, Skeleton, Text, useWide } from '@/shared/ui';
import { FocusStatusBar } from '@/shared/ui/FocusStatusBar';

// Until they have a booking of their own: the photo the sign-in pages open with.
const FALLBACK = require('../../../../../assets/images/auth/hotel.webp') as number;
// As on the event pages: a tiny copy blurred a little costs a low-end phone next to nothing.
const TINY_WIDTH = Platform.OS === 'android' ? 384 : 96;
const BLUR = { tiny: 8, original: 24 } as const;
export const HIDDEN = '••••••';

const isWeb = (url: string | null): url is string => url !== null && /^https:\/\//i.test(url);

type Props = {
  /** Left out on the Wallet tab, where the title moves left as on the other tabs. */
  onBack?: (() => void) | undefined;
  hidden: boolean | null;
  onToggleHidden: () => void;
  label: string;
  /** Null: still loading. `unknown`: it can't be shown at all. */
  amount: number | 'unknown' | null;
  note: string | null;
  /** For the photo of the last place they booked. Undefined: the plain ink. */
  entries: readonly Activity[] | undefined;
  children: ReactNode;
};

/** The last place they booked, or the sign-in photo. Fills what it is in. */
export function WalletPhoto({ entries }: { entries: readonly Activity[] }) {
  const { width } = useWindowDimensions();
  const last = entries.find((e) => isWeb(e.photo_url));
  const url = last?.photo_url ?? null;
  const poster = last?.poster === true;
  const sized =
    url === null
      ? null
      : (thumbnailUrl(url, poster ? TINY_WIDTH : PixelRatio.getPixelSizeForLayoutSize(width)) ??
        url);
  return (
    <Image
      testID="wallet-photo"
      source={sized === null ? FALLBACK : { uri: sized }}
      // A poster has words on it, which would run into ours.
      {...(poster ? { blurRadius: sized === url ? BLUR.original : BLUR.tiny } : {})}
      contentFit="cover"
      accessible={false}
      style={StyleSheet.absoluteFill}
    />
  );
}

/** The balance on a photo of the last place they booked, under an ink tint. */
export function BalanceHeader({
  onBack,
  hidden,
  onToggleHidden,
  label,
  amount,
  note,
  entries,
  children,
}: Props) {
  const insets = useContext(SafeAreaInsetsContext) ?? { top: 0 };
  const gutter = useWide() ? layout.tabletGutter : layout.phoneGutter;
  let shown: ReactNode;
  if (amount === 'unknown')
    shown = (
      <View style={{ minHeight: space.s10, justifyContent: 'center' }}>
        <Text variant="headline" tone="onInverse" align="center">
          Can’t show it yet
        </Text>
      </View>
    );
  else if (amount === null || hidden === null)
    shown = (
      <View
        testID="wallet-amount-loading"
        style={{ minHeight: space.s10, justifyContent: 'center' }}
      >
        <View
          style={{
            width: 168,
            height: space.s9,
            borderRadius: radius.r2,
            backgroundColor: color.wallet.bar,
          }}
        />
      </View>
    );
  else if (hidden)
    shown = (
      <View accessible accessibilityLabel="Hidden">
        <Text variant="displayLg" tone="onInverse" align="center">
          {HIDDEN}
        </Text>
      </View>
    );
  else shown = <CountedNaira amount={amount} />;
  return (
    <View
      style={{
        marginHorizontal: -gutter,
        paddingHorizontal: gutter,
        paddingTop: insets.top + space.s3,
        // The page's white top is pulled up over the last 16.
        paddingBottom: space.s8 + space.s5,
        gap: space.s7,
        backgroundColor: color.wallet.base,
        overflow: 'hidden',
      }}
    >
      <FocusStatusBar style="light" />
      {entries === undefined ? null : <WalletPhoto entries={entries} />}
      <View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, { backgroundColor: color.wallet.tint }]}
      />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s5 }}>
        {onBack === undefined ? null : (
          <IconButton icon={ArrowLeft} accessibilityLabel="Back" onPress={onBack} />
        )}
        <View style={{ flex: 1 }}>
          <Text
            variant={onBack === undefined ? 'display' : 'headline'}
            tone="onInverse"
            align={onBack === undefined ? 'left' : 'center'}
            {...(onBack === undefined ? { maxScale: 1.2 } : {})}
            accessibilityRole="header"
          >
            Wallet
          </Text>
        </View>
        <IconButton
          icon={hidden === true ? EyeOff : Eye}
          accessibilityLabel={hidden === true ? 'Show balance' : 'Hide balance'}
          onPress={onToggleHidden}
        />
      </View>
      <View style={{ alignItems: 'center' }}>
        <Text variant="bodySm" tone="onInverse" align="center">
          {label}
        </Text>
        {shown}
        {note === null ? null : (
          <Text variant="bodySm" tone="onInverse" align="center">
            {note}
          </Text>
        )}
      </View>
      {children}
    </View>
  );
}

/** The bars standing in for the state card and the list. */
export function WalletSkeleton() {
  return (
    <View accessible accessibilityLabel="Loading your wallet" style={{ gap: space.s8 }}>
      <View style={{ gap: space.s5 }}>
        <Skeleton height={20} width="60%" />
        <Skeleton height={28} radius="rFull" />
        <Skeleton height={16} width="80%" />
      </View>
      <TransactionsSkeleton />
    </View>
  );
}

export function TransactionsSkeleton() {
  return (
    <View style={{ gap: space.s7 }}>
      {[0, 1, 2].map((n) => (
        <View key={n} style={{ flexDirection: 'row', gap: space.s5, alignItems: 'center' }}>
          <Skeleton height={56} width={56} radius="r3" />
          <View style={{ flex: 1, gap: space.s3 }}>
            <Skeleton height={20} width="70%" />
            <Skeleton height={16} width="45%" />
          </View>
        </View>
      ))}
    </View>
  );
}
