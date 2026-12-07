import { useEffect, type ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';

import { motion, space } from '@/shared/theme';

const [w1, w2, w3, w4] = motion.easing.decelerate;
const RISE_EASE = Easing.bezier(w1, w2, w3, w4);

type Props = {
  /** Milliseconds before it starts. */
  delay: number;
  /** No motion: shown in place from the first frame. */
  still: boolean;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
};

/**
 * A small fade and lift on mount, driven by a shared value. Welcome used Reanimated's `entering`
 * layout animation for this, which in Release builds drew its views out of place (the block at the
 * top, the logo off screen, a dot on a button; TestFlight build 10, 2026-12-06). Opacity and
 * transform only, on the UI thread (MOTION.md).
 */
export function Rise({ delay, still, style, children }: Props) {
  const progress = useSharedValue(still ? 1 : 0);
  useEffect(() => {
    if (still) {
      progress.set(1);
      return;
    }
    progress.set(
      withDelay(delay, withTiming(1, { duration: motion.duration.sheet, easing: RISE_EASE })),
    );
  }, [delay, still, progress]);
  const rise = useAnimatedStyle(() => ({
    opacity: progress.get(),
    transform: [{ translateY: (1 - progress.get()) * space.s5 }],
  }));
  return <Animated.View style={[style, rise]}>{children}</Animated.View>;
}
