import { Image } from 'expo-image';
import { View } from 'react-native';

import type { Category } from '@/features/customer/domain/discover';
import { color, radius, space } from '@/shared/theme';
import { PressableScale, Text } from '@/shared/ui';

const HEIGHT = 128;

// Brand photos, as on Explore's category tiles: never a listing.
const TILES: readonly { category: Category; label: string; image: number }[] = [
  {
    category: 'hotels',
    label: 'Hotels',
    image: require('../../../../assets/images/auth/hotel.webp') as number,
  },
  {
    category: 'serviced_apartments',
    label: 'Apartments',
    image: require('../../../../assets/images/auth/apartment.webp') as number,
  },
  {
    category: 'events',
    label: 'Events',
    image: require('../../../../assets/images/auth/event.webp') as number,
  },
];

/** A way on for someone not ready to sign up: the three listing categories, side by side. */
export function BrowseTiles({ onBrowse }: { onBrowse: (category: Category) => void }) {
  return (
    <View style={{ flexDirection: 'row', gap: space.s5 }}>
      {TILES.map((t) => (
        <PressableScale
          key={t.category}
          accessibilityRole="button"
          accessibilityLabel={t.label}
          onPress={() => {
            onBrowse(t.category);
          }}
          style={{ flex: 1 }}
        >
          <View style={{ gap: space.s3 }}>
            <Image
              source={t.image}
              contentFit="cover"
              accessible={false}
              style={{ height: HEIGHT, borderRadius: radius.r4, backgroundColor: color.wash }}
            />
            <Text variant="bodyStrong" numberOfLines={1} maxScale={1.2} shrinkToFit>
              {t.label}
            </Text>
          </View>
        </PressableScale>
      ))}
    </View>
  );
}
