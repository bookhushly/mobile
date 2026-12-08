import { View } from 'react-native';
import Svg, { Circle, Ellipse, Path } from 'react-native-svg';

import type { Avatar } from '@/features/customer/domain/avatars';
import { AVATAR_ART, type AvatarShape } from '@/features/customer/ui/avatarArt';
import { color, radius } from '@/shared/theme';
import { AVATAR_COLORS, AVATAR_TONES, type AvatarColorKey } from '@/shared/theme/avatarColors';
import { Text } from '@/shared/ui';

type Props = {
  /** The picked person and tone; null shows the initials (the default until one is picked). */
  avatar: Avatar | null;
  initials: string;
  size: number;
};

function Shape({ shape, paint }: { shape: AvatarShape; paint: (k: AvatarColorKey) => string }) {
  const style = {
    fill: shape.fill === undefined ? 'none' : paint(shape.fill),
    stroke: shape.stroke === undefined ? undefined : paint(shape.stroke),
    strokeWidth: shape.w,
    strokeLinecap: shape.cap,
    strokeLinejoin: shape.cap,
    strokeDasharray: shape.dash,
    opacity: shape.o,
  };
  switch (shape.k) {
    case 'path':
      return <Path d={shape.d} {...style} />;
    case 'circle':
      return <Circle cx={shape.cx} cy={shape.cy} r={shape.r} {...style} />;
    case 'ellipse':
      return <Ellipse cx={shape.cx} cy={shape.cy} rx={shape.rx} ry={shape.ry} {...style} />;
  }
}

/** One illustrated person on a 120-unit square, in the picked skin tone. */
function Person({ avatar, size }: { avatar: Avatar; size: number }) {
  const tone = AVATAR_TONES[avatar.tone];
  const paint = (k: AvatarColorKey): string =>
    k === 'skin' || k === 'shade' || k === 'lip' ? tone[k] : AVATAR_COLORS[k];
  const art = AVATAR_ART[avatar.person];
  return (
    <Svg width={size} height={size} viewBox="0 0 120 120">
      <Circle cx={60} cy={60} r={60} fill={paint(art.ground)} />
      {art.shapes.map((shape, i) => (
        // The art is fixed data: index keys never reorder.
        <Shape key={i} shape={shape} paint={paint} />
      ))}
    </Svg>
  );
}

/** The customer's avatar: their picked person, or their initials on the wash. Decorative. */
export function CustomerAvatar({ avatar, initials, size }: Props) {
  return (
    <View
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      style={{
        width: size,
        height: size,
        borderRadius: radius.rFull,
        overflow: 'hidden',
        backgroundColor: color.wash,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {avatar === null ? (
        <Text variant={size >= 80 ? 'displaySm' : size >= 56 ? 'title' : 'label'} maxScale={1}>
          {initials}
        </Text>
      ) : (
        <Person avatar={avatar} size={size} />
      )}
    </View>
  );
}
