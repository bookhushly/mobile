import { Image } from 'expo-image';
import { View } from 'react-native';

import { VEHICLE_PHOTO } from '@/features/customer/ui/car/carPhotos';
import { SERVICE_PHOTO } from '@/features/customer/ui/logistics/logisticsPhotos';
import { SECURITY_CARD_PHOTO } from '@/features/customer/ui/security/securityPhotos';
import { color, elevation, radius, space } from '@/shared/theme';

/** A booking row's photo size: these stand in its place. */
export const ROW_PHOTO = 104;

export type MiniCardsKind = 'guest' | 'requests';

type Mini = {
  image: number;
  width: number;
  height: number;
  tilt: number;
  top: number;
  left: number;
};

// Brand and option photos, never a listing.
const CARDS: Record<MiniCardsKind, readonly Mini[]> = {
  guest: [
    {
      image: require('../../../../assets/images/auth/hotel.webp') as number,
      width: 48,
      height: 40,
      tilt: -8,
      top: 20,
      left: 8,
    },
    {
      image: require('../../../../assets/images/auth/event.webp') as number,
      width: 48,
      height: 40,
      tilt: 8,
      top: 28,
      left: 48,
    },
  ],
  requests: [
    { image: VEHICLE_PHOTO.suv, width: 36, height: 44, tilt: -10, top: 32, left: 8 },
    { image: SECURITY_CARD_PHOTO, width: 36, height: 44, tilt: 10, top: 32, left: 60 },
    { image: SERVICE_PHOTO.delivery, width: 44, height: 56, tilt: 0, top: 24, left: 30 },
  ],
};

/** Small tilted photo cards on grey: guest bookings to add, or requests that didn't load (faded). */
export function MiniCards({ kind }: { kind: MiniCardsKind }) {
  const faded = kind === 'requests';
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        width: ROW_PHOTO,
        height: ROW_PHOTO,
        borderRadius: radius.r4,
        borderCurve: 'continuous',
        backgroundColor: color.wash,
        overflow: 'hidden',
      }}
    >
      {CARDS[kind].map((c) => (
        <View
          key={c.left}
          style={{
            position: 'absolute',
            top: c.top,
            left: c.left,
            width: c.width,
            padding: space.s2 / 2,
            borderRadius: radius.r2,
            backgroundColor: color.surface,
            transform: [{ rotate: `${String(c.tilt)}deg` }],
            ...elevation.e2,
          }}
        >
          <Image
            source={c.image}
            contentFit="cover"
            accessible={false}
            style={{ height: c.height, borderRadius: radius.r2, opacity: faded ? 0.6 : 1 }}
          />
          {faded ? null : (
            <View style={{ padding: space.s2 / 2, paddingTop: space.s2, gap: space.s2 }}>
              <View
                style={{
                  height: space.s2,
                  width: '80%',
                  borderRadius: radius.rFull,
                  backgroundColor: color.border,
                }}
              />
              <View
                style={{
                  height: space.s2,
                  width: '50%',
                  borderRadius: radius.rFull,
                  backgroundColor: color.wash,
                }}
              />
            </View>
          )}
        </View>
      ))}
    </View>
  );
}
