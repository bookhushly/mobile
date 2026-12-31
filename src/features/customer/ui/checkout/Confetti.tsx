import { useEffect } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import { color, motion, radius } from '@/shared/theme';
import { useMotionTier } from '@/shared/ui';

/** Where each piece comes to rest, as parts of the screen, clear of the words and buttons. */
const PIECES: readonly { x: number; y: number; turn: number; shape: 'bar' | 'tall' | 'dot' }[] = [
  { x: 0.05, y: 0.22, turn: 49, shape: 'bar' },
  { x: 0.04, y: 0.41, turn: -23, shape: 'dot' },
  { x: 0.11, y: 0.51, turn: -23, shape: 'bar' },
  { x: 0.06, y: 0.61, turn: 44, shape: 'tall' },
  { x: 0.91, y: 0.21, turn: -34, shape: 'dot' },
  { x: 0.85, y: 0.29, turn: 67, shape: 'tall' },
  { x: 0.93, y: 0.38, turn: 31, shape: 'tall' },
  { x: 0.86, y: 0.49, turn: -30, shape: 'bar' },
  { x: 0.92, y: 0.58, turn: 65, shape: 'tall' },
  { x: 0.26, y: 0.11, turn: -55, shape: 'tall' },
  { x: 0.71, y: 0.12, turn: -63, shape: 'dot' },
  { x: 0.17, y: 0.65, turn: 13, shape: 'bar' },
  { x: 0.8, y: 0.65, turn: -20, shape: 'bar' },
  { x: 0.09, y: 0.15, turn: 5, shape: 'dot' },
  { x: 0.88, y: 0.15, turn: -69, shape: 'bar' },
  { x: 0.95, y: 0.7, turn: 34, shape: 'dot' },
];
const SHAPE = {
  bar: { width: 16, height: 8, borderRadius: 2 },
  tall: { width: 8, height: 16, borderRadius: 2 },
  dot: { width: 8, height: 8, borderRadius: radius.rFull },
} as const;
const BURST_MS = 1000;
const AFTER_MS = 420;
/** They burst from behind the tickets. */
const FROM = { x: 0.5, y: 0.43 };

type PieceProps = {
  piece: (typeof PIECES)[number];
  fill: string;
  width: number;
  height: number;
  burst: SharedValue<number>;
};

function Piece({ piece, fill, width, height, burst }: PieceProps) {
  const dx = (FROM.x - piece.x) * width;
  const dy = (FROM.y - piece.y) * height;
  const { turn } = piece;
  const style = useAnimatedStyle(() => {
    const left = 1 - burst.get();
    return {
      opacity: interpolate(burst.get(), [0, 0.2], [0, 1], 'clamp'),
      transform: [
        { translateX: left * dx },
        { translateY: left * dy },
        { rotate: `${String(turn + left * 360)}deg` },
        { scale: 0.4 + 0.6 * burst.get() },
      ],
    };
  });
  return (
    <Animated.View
      testID="confetti-piece"
      style={[
        {
          position: 'absolute',
          left: piece.x * width,
          top: piece.y * height,
          backgroundColor: fill,
          ...SHAPE[piece.shape],
        },
        style,
      ]}
    />
  );
}

/** One burst, then it rests (MOTION #17). One shared value moves every piece; still under Reduce Motion. */
export function Confetti() {
  const { width, height } = useWindowDimensions();
  const run = useMotionTier() === 'full';
  const burst = useSharedValue(run ? 0 : 1);
  useEffect(() => {
    const [a, b, c, d] = motion.easing.decelerate;
    burst.set(
      run
        ? withDelay(
            AFTER_MS,
            withTiming(1, { duration: BURST_MS, easing: Easing.bezier(a, b, c, d) }),
          )
        : 1,
    );
  }, [run, burst]);
  const fills = color.event.confetti;
  return (
    <View
      testID="confetti"
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={StyleSheet.absoluteFill}
    >
      {PIECES.map((piece, i) => (
        <Piece
          key={`${String(piece.x)}-${String(piece.y)}`}
          piece={piece}
          fill={fills[i % fills.length] ?? color.onInverse}
          width={width}
          height={height}
          burst={burst}
        />
      ))}
    </View>
  );
}
