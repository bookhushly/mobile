import { Image } from 'expo-image';
import { PixelRatio, Pressable, View } from 'react-native';

import type { SavedCard } from '@/features/customer/domain/savedPage';
import { thumbnailUrl } from '@/features/customer/domain/thumbnail';
import { KIND_ICON } from '@/features/customer/ui/BookingRow';
import { HeartButton } from '@/features/customer/ui/HeartButton';
import { ROW_PHOTO } from '@/features/customer/ui/MiniCards';
import { PillButton } from '@/features/customer/ui/PillButton';
import { savedPrice } from '@/features/customer/ui/savedPrice';
import { borderWidth, color, radius, space } from '@/shared/theme';
import { Icon, Text } from '@/shared/ui';

/** As a photo whose content didn't load (MiniCards): this listing isn't there to open. */
const FADED = 0.45;

type Props = { card: SavedCard; last: boolean; onOpen: () => void; onToggle: () => void };

/** A saved listing in a list, shaped like a booking row: photo, name, a line, then its price. */
export function SavedRow({ card, last, onOpen, onToggle }: Props) {
  const over = card.state === 'gone' || card.state === 'ended';
  const price = savedPrice(card.price);
  const foot = card.note ?? price?.shown ?? null;
  const photo = thumbnailUrl(card.image, PixelRatio.getPixelSizeForLayoutSize(ROW_PHOTO) * 1.5);
  const box = {
    width: ROW_PHOTO,
    height: ROW_PHOTO,
    borderRadius: radius.r4,
    backgroundColor: color.wash,
    opacity: over ? FADED : 1,
  };
  const picture =
    photo === null ? (
      <View style={[box, { alignItems: 'center', justifyContent: 'center' }]}>
        <Icon as={KIND_ICON[card.item.kind]} size="lg" tone="textSecondary" />
      </View>
    ) : (
      <Image
        source={{ uri: photo }}
        style={box}
        contentFit="cover"
        recyclingKey={card.item.id}
        transition={0}
        accessible={false}
      />
    );
  const words = (
    <View style={{ flex: 1 }}>
      <Text variant="bodyStrong" numberOfLines={2}>
        {card.title}
      </Text>
      <Text variant="bodySm" tone="textSecondary" numberOfLines={2}>
        {card.line}
      </Text>
      {foot === null ? null : <Text variant="label">{foot}</Text>}
      {over ? (
        <View style={{ marginTop: space.s3 }}>
          <PillButton label="Remove" onPress={onToggle} />
        </View>
      ) : null}
    </View>
  );
  const row = { flexDirection: 'row', alignItems: 'center', gap: space.s5 } as const;
  return (
    <View
      testID={`saved-${card.item.listingId}`}
      style={{
        ...row,
        gap: space.s3,
        paddingVertical: space.s5,
        borderBottomWidth: last ? 0 : borderWidth.hairline,
        borderBottomColor: color.border,
      }}
    >
      {card.state === 'gone' ? (
        // Its page would only say it isn't there.
        <View style={{ ...row, flex: 1 }}>
          {picture}
          {words}
        </View>
      ) : (
        <Pressable
          // Remove sits inside an ended row: as one element a screen reader couldn't reach it.
          accessible={!over}
          accessibilityRole="button"
          accessibilityLabel={[card.title, card.line, card.note ?? price?.spoken]
            .filter((s) => s !== undefined && s !== '')
            .join(', ')}
          onPress={onOpen}
          style={({ pressed }) => ({ ...row, flex: 1, opacity: pressed ? 0.85 : 1 })}
        >
          {picture}
          {words}
        </Pressable>
      )}
      {over ? null : <HeartButton bare title={card.title} saved onToggle={onToggle} />}
    </View>
  );
}
