import { Image } from 'expo-image';
import { Clock, Moon } from 'lucide-react-native';
import { FlatList, PixelRatio, Pressable, useWindowDimensions, View } from 'react-native';

import { countdown, whenLine } from '@/features/customer/domain/journey';
import { kindWord, type MyBooking } from '@/features/customer/domain/myBookings';
import { thumbnailUrl } from '@/features/customer/domain/thumbnail';
import type { IsoDate } from '@/shared/lib/lagosDay';
import { color, elevation, layout, radius, space } from '@/shared/theme';
import { Icon, Text, useWide } from '@/shared/ui';

/** The card's width on a phone; narrower screens show the next card peeking all the same. */
const CARD = 320;
const PHOTO = 220;
/** How much of the next card shows past the first, so the row reads as one you can swipe. */
const PEEK = 56;

type Props = { bookings: readonly MyBooking[]; today: IsoDate; onOpen: (b: MyBooking) => void };

// Account, Your bookings (owner, 2026-12-24, T4): big photo cards, swiped sideways, the next one
// peeking. The Bookings tab keeps the full list. The tag says how soon (owner, 2026-12-25: useful,
// and it keeps the card short); the dates are one line under the name.
export function BookingRail({ bookings, today, onOpen }: Props) {
  const { width } = useWindowDimensions();
  const gutter = useWide() ? layout.tabletGutter : layout.phoneGutter;
  const card = Math.min(CARD, width - gutter - PEEK);
  // A resized copy at the card's pixel width, not the original upload.
  const photoWidth = PixelRatio.getPixelSizeForLayoutSize(card);
  return (
    <FlatList
      horizontal
      data={bookings}
      keyExtractor={(b) => `${b.kind}:${b.id}`}
      showsHorizontalScrollIndicator={false}
      initialNumToRender={2}
      maxToRenderPerBatch={3}
      windowSize={3}
      snapToInterval={card + space.s5}
      decelerationRate="fast"
      // The shadow needs room inside the list's clip.
      style={{ marginHorizontal: -gutter }}
      contentContainerStyle={{
        gap: space.s5,
        paddingHorizontal: gutter,
        paddingTop: space.s2,
        paddingBottom: space.s5,
      }}
      accessibilityLabel="Your bookings"
      renderItem={({ item: b }) => {
        const title = b.title ?? kindWord(b.kind);
        const tag = countdown(b, today);
        const line = whenLine(b);
        return (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${title}, ${tag}, ${line}${b.pending ? `, ${b.next}` : ''}`}
            onPress={() => {
              onOpen(b);
            }}
            style={({ pressed }) => ({
              width: card,
              borderRadius: radius.r4,
              borderCurve: 'continuous',
              backgroundColor: color.surface,
              opacity: pressed ? 0.85 : 1,
              ...elevation.e3,
            })}
          >
            <View style={{ borderRadius: radius.r4, overflow: 'hidden' }}>
              <Image
                source={b.imageUrl === null ? undefined : { uri: thumbnailUrl(b.imageUrl, photoWidth) ?? b.imageUrl }}
                transition={0}
                contentFit="cover"
                accessible={false}
                style={{ height: PHOTO, backgroundColor: color.wash }}
              />
              <View
                style={{
                  position: 'absolute',
                  top: space.s5,
                  left: space.s5,
                  paddingHorizontal: space.s3,
                  paddingVertical: space.s2,
                  borderRadius: radius.rFull,
                  backgroundColor: color.surface,
                }}
              >
                <Text variant="labelSm" maxScale={1.2}>
                  {tag}
                </Text>
              </View>
              <View style={{ padding: space.s5, gap: space.s2 }}>
                <Text variant="bodyStrong" numberOfLines={1}>
                  {title}
                </Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s3 }}>
                  <Icon as={b.kind === 'event' ? Clock : Moon} size="sm" tone="textSecondary" />
                  <Text
                    variant="bodySm"
                    tone="textSecondary"
                    numberOfLines={1}
                    style={{ flexShrink: 1 }}
                  >
                    {line}
                  </Text>
                </View>
                {/* What they still have to do ("Finish paying to confirm") stays in words. */}
                {b.pending ? (
                  <Text variant="bodySm" tone="textSecondary" numberOfLines={2}>
                    {b.next}
                  </Text>
                ) : null}
              </View>
            </View>
          </Pressable>
        );
      }}
    />
  );
}
