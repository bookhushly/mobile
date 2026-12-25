import { Image } from 'expo-image';
import { BedDouble, Building2, Ticket, type LucideIcon } from 'lucide-react-native';
import { PixelRatio, Pressable, View } from 'react-native';

import { rowText, statusWord } from '@/features/customer/domain/bookingRowText';
import { kindWord, type BookingKind, type MyBooking } from '@/features/customer/domain/myBookings';
import { thumbnailUrl } from '@/features/customer/domain/thumbnail';
import { chipTone } from '@/features/customer/ui/chipTone';
import { ROW_PHOTO } from '@/features/customer/ui/MiniCards';
import type { IsoDate } from '@/shared/lib/lagosDay';
import { borderWidth, color, radius, space } from '@/shared/theme';
import { Icon, StatusPill, Text } from '@/shared/ui';

export const HIDDEN_LINE = 'Details aren’t available right now';

// Decorative, where there is no photo: the words beside it carry the meaning.
export const KIND_ICON: Record<BookingKind, LucideIcon> = {
  event: Ticket,
  hotel: BedDouble,
  apartment: Building2,
};

type Props = { booking: MyBooking; today: IsoDate; onPress: (b: MyBooking) => void };

// Owner, 2026-12-25 (L1): the photo first, then how soon it is, the name, its dates and one pill.
// The date tile went: nobody could tell what its number meant.
export function BookingRow({ booking: b, today, onPress }: Props) {
  // C4: a hidden listing still lists, as its kind word, with its dates and status.
  const hidden = b.title === null;
  const title = b.title ?? kindWord(b.kind);
  const { lead, line } = rowText(b, today);
  // "Hotel stay" over "Hotel stay" says nothing twice.
  const top = lead === title ? null : lead;
  const status = statusWord(b);
  // Wider than the box: a 3:2 photo has to fill the square's height too.
  const photo =
    thumbnailUrl(b.imageUrl, PixelRatio.getPixelSizeForLayoutSize(ROW_PHOTO) * 1.5) ??
    b.thumbUrl ??
    null;
  const spoken = [title, top, line, hidden ? HIDDEN_LINE : null, status]
    .filter((s): s is string => s !== null)
    .join(', ');
  const box = {
    width: ROW_PHOTO,
    height: ROW_PHOTO,
    borderRadius: radius.r4,
    backgroundColor: color.wash,
  };
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={spoken}
      onPress={() => {
        onPress(b);
      }}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.s5,
        paddingVertical: space.s5,
        borderBottomWidth: borderWidth.hairline,
        borderBottomColor: color.border,
        backgroundColor: pressed ? color.wash : 'transparent',
      })}
    >
      {photo !== null ? (
        <Image
          source={{ uri: photo }}
          // A wash while it loads.
          style={box}
          testID={`booking-thumb-${b.id}`}
          contentFit="cover"
          recyclingKey={b.id}
          transition={0}
          accessible={false}
        />
      ) : (
        <View style={[box, { alignItems: 'center', justifyContent: 'center' }]}>
          <Icon as={KIND_ICON[b.kind]} size="lg" tone="textSecondary" />
        </View>
      )}
      <View style={{ flex: 1 }}>
        {top === null ? null : (
          <Text variant="labelSm" tone="textSecondary" numberOfLines={1}>
            {top}
          </Text>
        )}
        <Text variant="bodyStrong" numberOfLines={1}>
          {title}
        </Text>
        <Text variant="bodySm" tone="textSecondary" numberOfLines={2}>
          {line}
        </Text>
        {hidden ? (
          <Text variant="caption" tone="textSecondary">
            {HIDDEN_LINE}
          </Text>
        ) : null}
        <View style={{ marginTop: space.s2 }}>
          <StatusPill tone={chipTone(b.tone)} label={status} size="sm" />
        </View>
      </View>
    </Pressable>
  );
}
