import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useContext } from 'react';
import { PixelRatio, StyleSheet, useWindowDimensions, View } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import { thumbnailUrl } from '@/features/customer/domain/thumbnail';
import { color, layout, space } from '@/shared/theme';
import { useWide } from '@/shared/ui';

/** The photo's height under the status bar. */
export const COVER_HEIGHT = 280;
/** How far the status and the name rise into the photo's faded foot. */
export const COVER_OVERLAP = 72;

/** The place they booked, edge to edge under the status bar, its foot fading into the page. */
export function BookingCover({ image, onFail }: { image: string; onFail: () => void }) {
  const insets = useContext(SafeAreaInsetsContext) ?? { top: 0 };
  const gutter = useWide() ? layout.tabletGutter : layout.phoneGutter;
  const { width } = useWindowDimensions();
  return (
    <View
      style={{
        marginHorizontal: -gutter,
        height: insets.top + COVER_HEIGHT,
        backgroundColor: color.wash,
      }}
    >
      <Image
        testID="booking-photo"
        source={{ uri: thumbnailUrl(image, PixelRatio.getPixelSizeForLayoutSize(width)) ?? image }}
        priority="high"
        contentFit="cover"
        onError={onFail}
        cachePolicy="memory-disk"
        accessible={false}
        style={StyleSheet.absoluteFill}
      />
      <LinearGradient
        colors={color.photoFoot.colors}
        locations={color.photoFoot.locations}
        style={StyleSheet.absoluteFill}
      />
      {/* So the phone's own clock and battery read on a dark photo; the rest is untouched. */}
      <LinearGradient
        testID="clock-fade"
        colors={color.photoClock.colors}
        locations={color.photoClock.locations}
        pointerEvents="none"
        style={{ position: 'absolute', top: 0, left: 0, right: 0, height: insets.top + space.s5 }}
      />
    </View>
  );
}
