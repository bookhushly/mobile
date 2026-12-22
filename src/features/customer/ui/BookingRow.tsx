import { Image } from 'expo-image';
import { BedDouble, Building2, Ticket, type LucideIcon } from 'lucide-react-native';
import { View } from 'react-native';

import { kindWord, type BookingKind, type MyBooking } from '@/features/customer/domain/myBookings';
import { chipTone } from '@/features/customer/ui/chipTone';
import { dayParts, shortDate } from '@/shared/lib/lagosDay';
import { color, radius, space, typeVariants } from '@/shared/theme';
import { DateTile, Icon, ListRow, StatusPill, Text } from '@/shared/ui';

export const HIDDEN_LINE = 'Details aren’t available right now';
const THUMB = 72;

// Decorative: the kind word beside it carries the meaning.
const KIND_ICON: Record<BookingKind, LucideIcon> = {
  event: Ticket,
  hotel: BedDouble,
  apartment: Building2,
};

type Props = { booking: MyBooking; onPress: (b: MyBooking) => void };

// Spec §3 / Mobbin §1: date tile · title · kind word + what's next · status chip · thumbnail.
export function BookingRow({ booking: b, onPress }: Props) {
  const kind = kindWord(b.kind);
  // C4: a hidden listing still lists, as its kind word, with its dates and status.
  const hidden = b.title === null;
  const title = b.title ?? kind;
  const subtitle = hidden ? b.next : `${kind} · ${b.next}`;
  const photo = b.thumbUrl ?? b.imageUrl;
  const spoken = [title, shortDate(b.start), subtitle, hidden ? HIDDEN_LINE : null, b.status]
    .filter((s): s is string => s !== null)
    .join(', ');
  return (
    <ListRow
      onPress={() => {
        onPress(b);
      }}
      leading={<DateTile tile={dayParts(b.start)} />}
      title={title}
      accessibilityLabel={spoken}
      note={
        <View style={{ gap: space.s2 }}>
          {/* Two lines: at the 16 pt secondary size one line cut "Finish paying to confirm" off. The
              icon sits level with the first line. */}
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.s2 }}>
            <View style={{ height: typeVariants.bodySm.lineHeight, justifyContent: 'center' }}>
              <Icon as={KIND_ICON[b.kind]} size="sm" tone="textSecondary" />
            </View>
            <Text variant="bodySm" tone="textSecondary" numberOfLines={2} style={{ flexShrink: 1 }}>
              {subtitle}
            </Text>
          </View>
          {hidden ? (
            <Text variant="caption" tone="textSecondary">
              {HIDDEN_LINE}
            </Text>
          ) : null}
          <StatusPill tone={chipTone(b.tone)} label={b.status} size="sm" />
        </View>
      }
      trailing={
        photo !== null ? (
          <Image
            source={{ uri: photo }}
            // A wash while it loads. The 256-wide copy when there is one (web PR 262).
            style={{
              width: THUMB,
              height: THUMB,
              borderRadius: radius.r3,
              backgroundColor: color.wash,
            }}
            testID={`booking-thumb-${b.id}`}
            contentFit="cover"
            recyclingKey={b.id}
            transition={0}
            accessible={false}
          />
        ) : undefined
      }
    />
  );
}
