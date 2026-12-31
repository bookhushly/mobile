import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import { Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { thumbnailUrl } from '@/features/customer/domain/thumbnail';
import { color } from '@/shared/theme';

// A tiny copy, blurred a little, looks like a large one blurred a lot, and costs a low-end phone
// next to nothing. An original the optimiser can't resize needs the stronger blur. Android's blur
// first shrinks the picture four times, so it starts from one four times as wide.
const TINY_WIDTH = Platform.OS === 'android' ? 384 : 96;
const BLUR = { tiny: 8, original: 24 } as const;

type Props = {
  /** The event's first photo; null: the plain deep violet. */
  image: string | null;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
  testID?: string;
};

/**
 * The event's own photo sets the colours (owner, 2026-12-26: the event page, tickets, paying and
 * after): blurred, under a deep violet tint that keeps white and gold text readable on any photo.
 */
export function EventStage({ image, style, children, testID }: Props) {
  const tiny = image === null ? null : thumbnailUrl(image, TINY_WIDTH);
  return (
    <View
      testID={testID}
      style={[{ backgroundColor: color.event.base, overflow: 'hidden' }, style]}
    >
      {tiny === null ? null : (
        <Image
          testID="event-stage-photo"
          source={{ uri: tiny }}
          blurRadius={tiny === image ? BLUR.original : BLUR.tiny}
          contentFit="cover"
          cachePolicy="memory-disk"
          accessible={false}
          style={StyleSheet.absoluteFill}
        />
      )}
      <View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, { backgroundColor: color.event.tint }]}
      />
      {children}
    </View>
  );
}
