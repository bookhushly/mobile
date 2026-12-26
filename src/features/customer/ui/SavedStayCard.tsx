import { Image } from 'expo-image';
import { PixelRatio, Pressable, useWindowDimensions, View } from 'react-native';

import type { SavedStay } from '@/features/customer/domain/savedPage';
import { thumbnailUrl } from '@/features/customer/domain/thumbnail';
import { KIND_ICON } from '@/features/customer/ui/BookingRow';
import { HeartButton } from '@/features/customer/ui/HeartButton';
import { color, elevation, layout, radius, space } from '@/shared/theme';
import { Icon, Text } from '@/shared/ui';

const PHOTO = 184;

type Props = { card: SavedStay['events'][number]; onOpen: () => void; onToggle: () => void };

/** A saved event that falls during a booked stay: its photo, and which night of the stay it is. */
export function SavedStayCard({ card, onOpen, onToggle }: Props) {
  const { width } = useWindowDimensions();
  const photo = thumbnailUrl(
    card.image,
    PixelRatio.getPixelSizeForLayoutSize(Math.min(width, layout.formMaxWidth)),
  );
  const label = [card.title, card.tag, card.line, card.note].filter((s) => s !== null).join(', ');
  const box = {
    height: PHOTO,
    borderTopLeftRadius: radius.r4,
    borderTopRightRadius: radius.r4,
    backgroundColor: color.wash,
  };
  return (
    <View
      testID={`saved-${card.item.listingId}`}
      style={{
        borderRadius: radius.r4,
        borderCurve: 'continuous',
        backgroundColor: color.surface,
        ...elevation.e2,
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={onOpen}
        style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1 })}
      >
        {photo === null ? (
          <View style={[box, { alignItems: 'center', justifyContent: 'center' }]}>
            <Icon as={KIND_ICON.event} size="lg" tone="textSecondary" />
          </View>
        ) : (
          <Image source={{ uri: photo }} style={box} contentFit="cover" accessible={false} />
        )}
        <View
          style={{
            position: 'absolute',
            top: space.s3,
            left: space.s3,
            paddingHorizontal: space.s3,
            paddingVertical: space.s2,
            borderRadius: radius.rFull,
            backgroundColor: color.surface,
          }}
        >
          <Text variant="labelSm">{card.tag}</Text>
        </View>
        <View style={{ padding: space.s5 }}>
          <Text variant="bodyStrong" numberOfLines={2}>
            {card.title}
          </Text>
          <Text variant="bodySm" tone="textSecondary" numberOfLines={2}>
            {card.line}
          </Text>
          {/* Its own line, so a long venue can't cut off "Sold out". */}
          {card.note === null ? null : <Text variant="label">{card.note}</Text>}
        </View>
      </Pressable>
      <View style={{ position: 'absolute', top: space.s3, right: space.s3 }}>
        <HeartButton title={card.title} saved onToggle={onToggle} />
      </View>
    </View>
  );
}
