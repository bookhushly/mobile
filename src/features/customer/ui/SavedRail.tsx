import { Image } from 'expo-image';
import { FlatList, Pressable, View } from 'react-native';

import type { SavedItem } from '@/features/customer/api/savedDb';
import { CARD_IMAGE_WIDTH, thumbnailUrl } from '@/features/customer/domain/thumbnail';
import { HeartButton } from '@/features/customer/ui/HeartButton';
import { color, layout, radius, space } from '@/shared/theme';
import { Text, useWide } from '@/shared/ui';

const TILE = 152;

type Props = {
  items: readonly SavedItem[];
  onOpen: (item: SavedItem) => void;
  onToggle: (item: SavedItem) => void;
};

// Account, Saved (owner, 2026-12-24, the T2 rail): square photos with the heart on them, swiped
// sideways. The Saved tab keeps the full list.
export function SavedRail({ items, onOpen, onToggle }: Props) {
  const gutter = useWide() ? layout.tabletGutter : layout.phoneGutter;
  return (
    <FlatList
      horizontal
      data={items}
      keyExtractor={(s) => s.id}
      showsHorizontalScrollIndicator={false}
      initialNumToRender={3}
      maxToRenderPerBatch={3}
      windowSize={3}
      style={{ marginHorizontal: -gutter }}
      contentContainerStyle={{ gap: space.s5, paddingHorizontal: gutter }}
      accessibilityLabel="Saved"
      renderItem={({ item }) => {
        const title = item.title ?? 'Saved place';
        return (
          <View style={{ width: TILE, gap: space.s3 }}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={item.location === null ? title : `${title}, ${item.location}`}
              onPress={() => {
                onOpen(item);
              }}
              style={({ pressed }) => ({ gap: space.s3, opacity: pressed ? 0.85 : 1 })}
            >
              <Image
                source={item.image === null ? undefined : { uri: thumbnailUrl(item.image, CARD_IMAGE_WIDTH) ?? item.image }}
                contentFit="cover"
                accessible={false}
                style={{
                  width: TILE,
                  height: TILE,
                  borderRadius: radius.r4,
                  backgroundColor: color.wash,
                }}
              />
              <View>
                <Text variant="label" numberOfLines={1}>
                  {title}
                </Text>
                {item.location === null ? null : (
                  <Text variant="caption" tone="textSecondary" numberOfLines={1}>
                    {item.location}
                  </Text>
                )}
              </View>
            </Pressable>
            <View style={{ position: 'absolute', top: space.s3, right: space.s3 }}>
              <HeartButton
                title={title}
                saved
                onToggle={() => {
                  onToggle(item);
                }}
              />
            </View>
          </View>
        );
      }}
    />
  );
}
