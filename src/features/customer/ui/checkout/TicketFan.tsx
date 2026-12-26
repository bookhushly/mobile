import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { fanOf, type FanCard } from '@/features/customer/domain/checkout/ticketPicks';
import { fitWhole } from '@/features/customer/domain/eventPage';
import { thumbnailUrl } from '@/features/customer/domain/thumbnail';
import { borderWidth, color, motion, radius, space } from '@/shared/theme';
import { Text, useMotionTier } from '@/shared/ui';

/** Each ticket's space; the poster is shown whole inside it. */
const CARD = { width: 176, height: 220 };
/** What shows above the white sheet; the rest runs under it. */
const SHOWN = 208;
const RISE = 24;
const [a, b, c, d] = motion.easing.decelerate;
const MOVE = { duration: motion.duration.moderate, easing: Easing.bezier(a, b, c, d) };

type Props = {
  title: string;
  image: string | null;
  total: number;
  vip: number;
  /** "2 tickets", for a screen reader. */
  words: string;
};

type CardProps = { card: FanCard; title: string; image: string | null };

function Ticket({ card, title, image }: CardProps) {
  const still = useMotionTier() === 'none';
  const [ratio, setRatio] = useState(CARD.width / CARD.height);
  const [failed, setFailed] = useState(false);
  const size = fitWhole(ratio, CARD);
  const shift = useSharedValue(card.shift);
  const tilt = useSharedValue(card.tilt);
  const rise = useSharedValue(still ? 0 : 1);
  useEffect(() => {
    shift.set(still ? card.shift : withTiming(card.shift, MOVE));
    tilt.set(still ? card.tilt : withTiming(card.tilt, MOVE));
    rise.set(still ? 0 : withTiming(0, MOVE));
  }, [card.shift, card.tilt, still, shift, tilt, rise]);
  const style = useAnimatedStyle(() => ({
    opacity: 1 - rise.get(),
    transform: [
      { translateX: shift.get() },
      { translateY: rise.get() * RISE },
      { rotate: `${String(tilt.get())}deg` },
    ],
  }));
  return (
    <Animated.View
      testID="fan-ticket"
      style={[
        {
          position: 'absolute',
          left: '50%',
          marginLeft: -size.width / 2,
          ...size,
          borderRadius: radius.r4,
          borderCurve: 'continuous',
          overflow: 'hidden',
          backgroundColor: color.event.base,
          transformOrigin: '50% 130%',
        },
        style,
      ]}
    >
      {image === null || failed ? (
        <View style={{ flex: 1, padding: space.s5, justifyContent: 'flex-end' }}>
          <Text variant="label" tone="onInverse" numberOfLines={4} maxScale={1}>
            {title}
          </Text>
        </View>
      ) : (
        <Image
          source={{ uri: thumbnailUrl(image, CARD.width * 2) ?? image }}
          contentFit="contain"
          cachePolicy="memory-disk"
          accessible={false}
          onError={() => {
            setFailed(true);
          }}
          onLoad={({ source }) => {
            if (source.width > 0 && source.height > 0) setRatio(source.width / source.height);
          }}
          style={size}
        />
      )}
      {card.vip ? (
        <View
          style={{
            position: 'absolute',
            top: space.s3,
            right: space.s3,
            paddingHorizontal: space.s3,
            borderRadius: radius.rFull,
            backgroundColor: color.event.accent,
          }}
        >
          <Text variant="labelSm" maxScale={1}>
            VIP
          </Text>
        </View>
      ) : null}
    </Animated.View>
  );
}

/**
 * Their tickets gather as they add them (owner, 2026-12-26, Choose tickets B): up to five, spread
 * like a hand of cards. Still under Reduce Motion.
 */
export function TicketFan({ title, image, total, vip, words }: Props) {
  const fan = fanOf(total, vip);
  return (
    <View
      testID="ticket-fan"
      accessible
      accessibilityRole="image"
      accessibilityLabel={total === 0 ? 'No tickets chosen yet' : `Your tickets so far: ${words}`}
      style={{ height: SHOWN }}
    >
      {fan.length === 0 ? (
        <View
          style={{
            alignSelf: 'center',
            ...CARD,
            padding: space.s5,
            alignItems: 'center',
            justifyContent: 'center',
            borderRadius: radius.r4,
            borderWidth: borderWidth.thick,
            borderStyle: 'dashed',
            borderColor: color.onInverseMuted,
          }}
        >
          <Text variant="label" tone="onInverse" align="center" maxScale={1.3}>
            Your tickets will show here
          </Text>
        </View>
      ) : (
        fan.map((card, i) => <Ticket key={String(i)} card={card} title={title} image={image} />)
      )}
    </View>
  );
}
