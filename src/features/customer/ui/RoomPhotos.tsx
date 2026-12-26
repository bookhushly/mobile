import { Image } from 'expo-image';
import { useState } from 'react';
import { FlatList, PixelRatio, View } from 'react-native';

import { thumbnailUrl } from '@/features/customer/domain/thumbnail';
import { color, layout, radius, space } from '@/shared/theme';
import { useWide } from '@/shared/ui';

const RATIO = 3 / 2;
// The next photo shows at the edge, so it's plain there is more to swipe (as in Gallery).
const PEEK = space.s7;

type Props = { images: readonly string[]; room: string };

/** The photos of the room they booked: swiped sideways to the screen's edge, or one full width. */
export function RoomPhotos({ images: all, room }: Props) {
  // One that won't load is left out, never a grey block.
  const [failed, setFailed] = useState<readonly string[]>([]);
  const images = all.filter((u) => !failed.includes(u));
  const gutter = useWide() ? layout.tabletGutter : layout.phoneGutter;
  const [width, setWidth] = useState(0);
  const many = images.length > 1;
  const item = many ? width - PEEK : width;
  const step = item + space.s3;
  const px = PixelRatio.getPixelSizeForLayoutSize(item);
  if (images.length === 0) return null;
  return (
    <View
      testID="room-photos"
      onLayout={(e) => {
        setWidth(e.nativeEvent.layout.width);
      }}
      style={{ minHeight: item > 0 ? item / RATIO : undefined }}
    >
      {width === 0 ? null : (
        <FlatList
          horizontal
          scrollEnabled={many}
          data={images}
          keyExtractor={(u) => u}
          showsHorizontalScrollIndicator={false}
          snapToInterval={step}
          snapToAlignment="start"
          decelerationRate="fast"
          disableIntervalMomentum
          initialNumToRender={2}
          windowSize={3}
          style={{ marginHorizontal: -gutter }}
          contentContainerStyle={{ paddingHorizontal: gutter, gap: space.s3 }}
          renderItem={({ item: uri, index }) => (
            <Image
              source={{ uri: thumbnailUrl(uri, px) ?? uri }}
              recyclingKey={uri}
              contentFit="cover"
              onError={() => {
                setFailed((f) => [...f, uri]);
              }}
              accessible
              accessibilityRole="image"
              accessibilityLabel={
                many
                  ? `${room}, photo ${String(index + 1)} of ${String(images.length)}`
                  : `${room}, photo`
              }
              style={{
                width: item,
                height: item / RATIO,
                borderRadius: radius.r4,
                backgroundColor: color.wash,
              }}
            />
          )}
        />
      )}
    </View>
  );
}
