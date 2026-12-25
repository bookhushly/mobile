import { Image } from 'expo-image';
import { Heart } from 'lucide-react-native';
import { View } from 'react-native';

import { color, elevation, iconSize, iconStroke, radius, space } from '@/shared/theme';

const SIDE = 124;
const MIDDLE = 156;
const TILT = 8;
const HEART = 32;
const FADED = 0.45;

type Props = {
  /** Left, middle, right. Brand photos only, never listings. */
  photos: readonly [number, number, number];
  /** `booking`: a card with blank lines under the photo; `saved`: a photo with a saved heart. */
  kind: 'booking' | 'saved';
  accessibilityLabel: string;
  /** Washed-out photos: these cards stand for content that didn't load. */
  faded?: boolean;
};

/** A blank line of a sample card: it stands for text and never claims a real booking. */
function Line({ width, tone }: { width: `${number}%`; tone: string }) {
  return (
    <View style={{ width, height: space.s3, borderRadius: radius.rFull, backgroundColor: tone }} />
  );
}

function Card({
  image,
  kind,
  at,
  faded,
}: {
  image: number;
  kind: Props['kind'];
  at: 'left' | 'middle' | 'right';
  faded: boolean;
}) {
  const width = at === 'middle' ? MIDDLE : SIDE;
  const tilt = at === 'left' ? -TILT : at === 'right' ? TILT : 0;
  return (
    <View
      style={{
        width,
        padding: space.s2,
        borderRadius: radius.r4,
        backgroundColor: color.surface,
        zIndex: at === 'middle' ? 2 : 1,
        marginTop: at === 'middle' ? 0 : space.s5,
        marginRight: at === 'left' ? -space.s7 : 0,
        marginLeft: at === 'right' ? -space.s7 : 0,
        transform: [{ rotate: `${String(tilt)}deg` }],
        ...elevation.e3,
      }}
    >
      <Image
        source={image}
        contentFit="cover"
        accessible={false}
        style={{
          aspectRatio: kind === 'saved' ? 0.86 : 1.16,
          borderRadius: radius.r3,
          backgroundColor: color.wash,
          opacity: faded ? FADED : 1,
        }}
      />
      {kind === 'saved' ? (
        <View
          style={{
            position: 'absolute',
            top: space.s5,
            // On the left card the middle one covers the right corner.
            ...(at === 'left' ? { left: space.s5 } : { right: space.s5 }),
            width: HEART,
            height: HEART,
            borderRadius: radius.rFull,
            backgroundColor: color.surface,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Heart
            size={iconSize.sm}
            color={color.actionFill}
            fill={color.actionFill}
            strokeWidth={iconStroke}
          />
        </View>
      ) : (
        <View style={{ padding: space.s3, gap: space.s3 }}>
          <Line width="80%" tone={color.border} />
          <Line width="52%" tone={color.wash} />
        </View>
      )}
    </View>
  );
}

/** Three tilted photo cards over a cover's foot, on the signed-out tabs (owner, 2026-12-25, B1). */
export function PhotoFan({ photos, kind, accessibilityLabel, faded = false }: Props) {
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel}
      style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'flex-start' }}
    >
      <Card image={photos[0]} kind={kind} at="left" faded={faded} />
      <Card image={photos[1]} kind={kind} at="middle" faded={faded} />
      <Card image={photos[2]} kind={kind} at="right" faded={faded} />
    </View>
  );
}
