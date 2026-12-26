import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { CalendarDays } from 'lucide-react-native';
import { useContext, type ReactNode } from 'react';
import { PixelRatio, StyleSheet, useWindowDimensions, View } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import { thumbnailUrl } from '@/features/customer/domain/thumbnail';
import { color, layout, radius, space } from '@/shared/theme';
import { Icon, Text, useWide } from '@/shared/ui';
import { FocusStatusBar } from '@/shared/ui/FocusStatusBar';

/** The cover's height under the status bar; the profile rises into its lower part. */
export const COVER_HEIGHT = 320;
/** Signed in: the name sits beside the picture at the photo's foot, so the photo is shorter. */
export const PROFILE_COVER_HEIGHT = 208;
/** How far the picture (or the signed-out photos) rises into the cover's foot. */
export const COVER_RISE = 120;
/**
 * `overlayUntil` for a page that opens on this cover: the clock is white only while the tint is
 * behind it. Past the photo's tint it would be white on a pale photo.
 */
export const COVER_CLOCK = 64;
// Shown until they have a trip of their own: the photo the sign-in pages open with.
const FALLBACK = require('../../../../assets/images/auth/hotel.webp') as number;

type Props = {
  /** The page's title, white over the photo. */
  title?: string;
  /** Their next trip's photo, else their last one's; null for the fallback. */
  image: string | null;
  /** "Next stay · The Lagoon House, 22 Jan"; null when nothing is coming up. */
  nextLine: string | null;
  /** Shorter than the usual cover (the signed-in Account). */
  height?: number;
  /** The bundled photo shown when `image` is null. */
  fallback?: number;
  /** A button on the title's line, at the right (the bell). */
  right?: ReactNode;
  /** Above the title (Back). The tint is held lower to stay behind it. */
  top?: ReactNode;
  /** Under the title, on the photo (a search field). */
  children?: ReactNode;
};

// Account (owner, 2026-12-24, P4): the photo runs edge to edge under the status bar and fades
// slowly into the page; the page title sits on an ink tint at the top, the next trip in a pill.
// The signed-out Bookings and Saved tabs share it (owner, 2026-12-25, B1).
export function AccountCover({
  title = 'Account',
  image,
  nextLine,
  fallback = FALLBACK,
  height = COVER_HEIGHT,
  right,
  top,
  children,
}: Props) {
  // The tint reaches lower when Back pushes the title down, or when the photo itself is shorter.
  const fade = top === undefined && height >= COVER_HEIGHT ? color.coverFade : color.coverFadeLow;
  const insets = useContext(SafeAreaInsetsContext) ?? { top: 0 };
  const gutter = useWide() ? layout.tabletGutter : layout.phoneGutter;
  const { width } = useWindowDimensions();
  return (
    <View
      testID="account-cover"
      style={{
        marginHorizontal: -gutter,
        height: insets.top + height,
        paddingTop: insets.top + space.s5,
        paddingHorizontal: gutter,
        gap: space.s3,
      }}
    >
      <FocusStatusBar style="light" />
      <Image
        source={
          image === null
            ? fallback
            : { uri: thumbnailUrl(image, PixelRatio.getPixelSizeForLayoutSize(width)) ?? image }
        }
        priority="high"
        contentFit="cover"
        accessible={false}
        style={StyleSheet.absoluteFill}
      />
      <LinearGradient
        colors={fade.colors}
        locations={fade.locations}
        style={StyleSheet.absoluteFill}
      />
      {top === undefined ? null : <View style={{ alignSelf: 'flex-start' }}>{top}</View>}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: space.s5,
        }}
      >
        <Text
          variant="display"
          tone="onInverse"
          accessibilityRole="header"
          // Under a Back button the tint has no room for a second line: one line, a touch smaller
          // on a 320 pt phone.
          maxScale={1.2}
          {...(top === undefined ? {} : { numberOfLines: 1, shrinkToFit: true })}
          style={{ flexShrink: 1 }}
        >
          {title}
        </Text>
        {right}
      </View>
      {nextLine === null ? null : (
        <View
          style={{
            alignSelf: 'flex-start',
            flexDirection: 'row',
            alignItems: 'center',
            gap: space.s3,
            paddingHorizontal: space.s3,
            paddingVertical: space.s2,
            borderRadius: radius.rFull,
            backgroundColor: color.coverPill,
            maxWidth: '100%',
          }}
        >
          <Icon as={CalendarDays} size="xs" tone="onInverse" />
          <Text variant="labelSm" tone="onInverse" numberOfLines={2} style={{ flexShrink: 1 }}>
            {nextLine}
          </Text>
        </View>
      )}
      {children === undefined ? null : <View style={{ marginTop: space.s5 }}>{children}</View>}
    </View>
  );
}
