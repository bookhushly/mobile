import { Image } from 'expo-image';
import { PixelRatio, Pressable, useWindowDimensions, View } from 'react-native';

import type { SavedCard } from '@/features/customer/domain/savedPage';
import { thumbnailUrl } from '@/features/customer/domain/thumbnail';
import { KIND_ICON } from '@/features/customer/ui/BookingRow';
import { HeartButton } from '@/features/customer/ui/HeartButton';
import { ROW_PHOTO } from '@/features/customer/ui/MiniCards';
import { PillButton } from '@/features/customer/ui/PillButton';
import { savedPrice } from '@/features/customer/ui/savedPrice';
import { borderWidth, color, radius, space } from '@/shared/theme';
import { Icon, Text } from '@/shared/ui';

/** Below this, or with larger text, two lines would cut a name: it runs as long as it needs. */
const NARROW = 360;
const LARGE_TEXT = 1.2;
/** As a photo whose content didn't load (MiniCards): this listing isn't there to open. */
const FADED = 0.45;

type Props = { card: SavedCard; last: boolean; onOpen: () => void; onToggle: () => void };

/** A saved listing in a list, shaped like a booking row: photo, name, a line, then its price. */
export function SavedRow({ card, last, onOpen, onToggle }: Props) {
  const { width, fontScale } = useWindowDimensions();
  const lines = width < NARROW || fontScale > LARGE_TEXT ? undefined : 2;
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
    <>
      <Text variant="bodyStrong" numberOfLines={lines}>
        {card.title}
      </Text>
      <Text variant="bodySm" tone="textSecondary" numberOfLines={lines}>
        {card.line}
      </Text>
      {foot === null ? null : <Text variant="label">{foot}</Text>}
    </>
  );
  const label = [card.title, card.line, card.note ?? price?.spoken]
    .filter((s) => s !== undefined && s !== '')
    .join(', ');
  const row = { flexDirection: 'row', alignItems: 'center', gap: space.s5 } as const;
  const pressed = (p: { pressed: boolean }) => ({ opacity: p.pressed ? 0.85 : 1 });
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
      {over ? (
        <View style={{ ...row, flex: 1 }}>
          {picture}
          <View style={{ flex: 1, gap: space.s3 }}>
            {card.state === 'gone' ? (
              // Its page would only say it isn't there.
              <View>{words}</View>
            ) : (
              // Its own button beside Remove: one inside the other, a screen reader reaches neither.
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={label}
                onPress={onOpen}
                style={pressed}
              >
                {words}
              </Pressable>
            )}
            <PillButton
              label="Remove"
              accessibilityLabel={`Remove ${card.title} from saved`}
              onPress={onToggle}
            />
          </View>
        </View>
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={label}
          onPress={onOpen}
          style={(p) => ({ ...row, flex: 1, ...pressed(p) })}
        >
          {picture}
          <View style={{ flex: 1 }}>{words}</View>
        </Pressable>
      )}
      {over ? null : <HeartButton bare title={card.title} saved onToggle={onToggle} />}
    </View>
  );
}
