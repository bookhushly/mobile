import { Image } from 'expo-image';
import { useEffect } from 'react';
import { PixelRatio, useWindowDimensions, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import type { GoingTicket } from '@/features/customer/domain/checkout/goingWords';
import { fitWhole } from '@/features/customer/domain/eventPage';
import { usePosterPhoto } from '@/features/customer/ui/usePosterPhoto';
import { color, motion, radius, space } from '@/shared/theme';
import { SuccessMark, Text, useMotionTier } from '@/shared/ui';

const PORTRAIT = 4 / 5;
const POSTER = { tallest: 290, least: 160, fullFrom: 844 };

/** Whole on a tall phone; smaller on a short one, so the words and links under it still fit. */
function posterFor(screen: number): { width: number; height: number } {
  const height = Math.max(
    POSTER.least,
    Math.min(POSTER.tallest, POSTER.tallest - (POSTER.fullFrom - screen) * 0.7),
  );
  return { width: height * PORTRAIT, height };
}

const STAMP = 64;
const STAMP_AT = 640;
/** The front ticket lies to the right, the one behind it to the left. */
const LIE = { alone: { x: 0, turn: 3 }, front: { x: 24, turn: 4 }, back: { x: -32, turn: -9 } };
const STAGGER_MS = 120;

type CardProps = {
  ticket: GoingTicket;
  title: string;
  image: string | null;
  lie: { x: number; turn: number };
  delay: number;
  stamped: boolean;
};

function Card({ ticket, title, image, lie, delay, stamped }: CardProps) {
  const run = useMotionTier() === 'full';
  const { height } = useWindowDimensions();
  const poster = posterFor(height);
  const { ratio, failed, ...photo } = usePosterPhoto(
    image ?? '',
    PixelRatio.getPixelSizeForLayoutSize(poster.width),
  );
  const size = fitWhole(ratio ?? PORTRAIT, poster);
  const away = useSharedValue(run ? 1 : 0);
  const stamp = useSharedValue(run ? 0 : 1);
  useEffect(() => {
    away.set(run ? withDelay(delay, withSpring(0, motion.spring.playful)) : 0);
    stamp.set(run ? withDelay(STAMP_AT, withTiming(1, { duration: motion.duration.moderate })) : 1);
  }, [run, delay, away, stamp]);
  const flies = useAnimatedStyle(() => ({
    transform: [
      { translateX: lie.x * (1 - away.get()) },
      { translateY: away.get() * height },
      { rotate: `${String(lie.turn * (1 - away.get()))}deg` },
    ],
  }));
  const lands = useAnimatedStyle(() => ({
    opacity: stamp.get(),
    transform: [{ scale: 1.8 - 0.8 * stamp.get() }],
  }));
  return (
    <Animated.View
      testID="going-ticket"
      style={[{ position: 'absolute', alignSelf: 'center', width: size.width }, flies]}
    >
      <View
        style={{
          borderRadius: radius.r4,
          borderCurve: 'continuous',
          overflow: 'hidden',
          backgroundColor: color.surface,
        }}
      >
        <View style={{ ...size, backgroundColor: color.event.base }}>
          {image === null || failed ? (
            <View style={{ flex: 1, padding: space.s5, justifyContent: 'flex-end' }}>
              <Text variant="title" tone="onInverse" numberOfLines={4} maxScale={1}>
                {title}
              </Text>
            </View>
          ) : (
            <Image
              {...photo}
              contentFit="contain"
              cachePolicy="memory-disk"
              accessible={false}
              style={size}
            />
          )}
        </View>
        <View style={{ paddingHorizontal: space.s5, paddingVertical: space.s3 }}>
          <Text variant="bodyStrong" numberOfLines={1} maxScale={1.15}>
            {ticket.type}
          </Text>
          <Text variant="bodySm" tone="textSecondary" numberOfLines={1} maxScale={1.15}>
            {ticket.place}
          </Text>
        </View>
      </View>
      {stamped ? (
        <Animated.View
          testID="going-stamp"
          style={[
            {
              position: 'absolute',
              right: -space.s5,
              bottom: space.s9,
              padding: space.s2,
              borderRadius: radius.rFull,
              backgroundColor: color.surface,
            },
            lands,
          ]}
        >
          <SuccessMark size={STAMP} />
        </Animated.View>
      ) : null}
    </Animated.View>
  );
}

type Props = {
  tickets: readonly GoingTicket[];
  title: string;
  image: string | null;
};

/** Their tickets fly in and are stamped (MOTION #17): the first two, however many they bought. */
export function GoingTickets({ tickets, title, image }: Props) {
  const [front, back] = tickets;
  const { height } = useWindowDimensions();
  if (front === undefined) return null;
  const card = { title, image };
  return (
    <View
      testID="going-tickets"
      accessible
      accessibilityRole="image"
      accessibilityLabel={`Your tickets: ${tickets.map((t) => `${t.type}, ${t.place}`).join('; ')}`}
      // The tilted corners and the stub need more than the poster's own height.
      style={{ height: posterFor(height).height + space.s11 + space.s8 }}
    >
      {back === undefined ? null : (
        <Card {...card} ticket={back} lie={LIE.back} delay={STAGGER_MS} stamped={false} />
      )}
      <Card
        {...card}
        ticket={front}
        lie={back === undefined ? LIE.alone : LIE.front}
        delay={0}
        stamped
      />
    </View>
  );
}
