import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { CalendarDays } from 'lucide-react-native';
import { useContext } from 'react';
import { PixelRatio, StyleSheet, useWindowDimensions, View } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import { thumbnailUrl } from '@/features/customer/domain/thumbnail';
import { color, layout, radius, space } from '@/shared/theme';
import { Icon, Text, useWide } from '@/shared/ui';
import { FocusStatusBar } from '@/shared/ui/FocusStatusBar';

/** The cover's height under the status bar; the profile rises into its lower part. */
export const COVER_HEIGHT = 320;
/** How far the picture (or the signed-out photos) rises into the cover's foot. */
export const COVER_RISE = 120;
// Shown until they have a trip of their own: the photo the sign-in pages open with.
const FALLBACK = require('../../../../assets/images/auth/hotel.webp') as number;

type Props = {
  /** Their next trip's photo, else their last one's; null for the fallback. */
  image: string | null;
  /** "Next stay · The Lagoon House, 22 Jan"; null when nothing is coming up. */
  nextLine: string | null;
};

// Account (owner, 2026-12-24, P4): the photo runs edge to edge under the status bar and fades
// slowly into the page; the page title sits on a light tint at the top, the next trip in a pill.
export function AccountCover({ image, nextLine }: Props) {
  const insets = useContext(SafeAreaInsetsContext) ?? { top: 0 };
  const gutter = useWide() ? layout.tabletGutter : layout.phoneGutter;
  const { width } = useWindowDimensions();
  return (
    <View
      testID="account-cover"
      style={{
        marginHorizontal: -gutter,
        height: insets.top + COVER_HEIGHT,
        paddingTop: insets.top + space.s5,
        paddingHorizontal: gutter,
        gap: space.s3,
      }}
    >
      <FocusStatusBar style="light" />
      <Image
        source={
          image === null
            ? FALLBACK
            : { uri: thumbnailUrl(image, PixelRatio.getPixelSizeForLayoutSize(width)) ?? image }
        }
        priority="high"
        contentFit="cover"
        accessible={false}
        style={StyleSheet.absoluteFill}
      />
      <LinearGradient
        colors={color.coverFade.colors}
        locations={color.coverFade.locations}
        style={StyleSheet.absoluteFill}
      />
      <Text variant="display" tone="onInverse" accessibilityRole="header" maxScale={1.2}>
        Account
      </Text>
      {nextLine === null ? null : (
        <View
          style={{
            alignSelf: 'flex-start',
            flexDirection: 'row',
            alignItems: 'center',
            gap: space.s3,
            paddingHorizontal: space.s5,
            paddingVertical: space.s3,
            borderRadius: radius.rFull,
            backgroundColor: color.coverPill,
            maxWidth: '100%',
          }}
        >
          <Icon as={CalendarDays} size="sm" tone="onInverse" />
          <Text variant="label" tone="onInverse" numberOfLines={2} style={{ flexShrink: 1 }}>
            {nextLine}
          </Text>
        </View>
      )}
    </View>
  );
}
