import { Image } from 'expo-image';
import { Clock, Moon, QrCode, Ticket, type LucideIcon } from 'lucide-react-native';
import { FlatList, PixelRatio, Pressable, useWindowDimensions, View } from 'react-native';

import { statusWord } from '@/features/customer/domain/bookingRowText';
import { whenLine } from '@/features/customer/domain/journey';
import { kindWord, type MyBooking } from '@/features/customer/domain/myBookings';
import { thumbnailUrl } from '@/features/customer/domain/thumbnail';
import { KIND_ICON } from '@/features/customer/ui/BookingRow';
import { chipTone } from '@/features/customer/ui/chipTone';
import type { MainAction } from '@/features/customer/ui/mainAction';
import { color, elevation, layout, radius, space } from '@/shared/theme';
import { Button, Icon, StatusPill, Text, useWide } from '@/shared/ui';

const CARD = 344;
const PHOTO = 200;
/** How much of the next card shows past the first, so the row reads as one you can swipe. */
const PEEK = 40;

const photoBox = {
  height: PHOTO,
  borderTopLeftRadius: radius.r4,
  borderTopRightRadius: radius.r4,
  backgroundColor: color.wash,
};

type Props = {
  bookings: readonly MyBooking[];
  actionOf: (b: MyBooking) => MainAction;
  onOpen: (b: MyBooking) => void;
  onShowTickets: (b: MyBooking) => void;
  onShowCheckInCode: (b: MyBooking) => void;
};

const BUTTON: Record<MainAction, { label: string; icon?: LucideIcon }> = {
  tickets: { label: 'Show tickets', icon: Ticket },
  checkInCode: { label: 'Show check-in code', icon: QrCode },
  open: { label: 'View booking' },
};

// C3 and the owner's L1 (2026-12-25): what happens today leads Bookings, as big photo cards swiped
// sideways like Account's. The card opens the booking, so one button is left: what the door needs.
export function TodayRail({ bookings, actionOf, onOpen, onShowTickets, onShowCheckInCode }: Props) {
  const { width } = useWindowDimensions();
  const gutter = useWide() ? layout.tabletGutter : layout.phoneGutter;
  const single = bookings.length === 1;
  const card = single
    ? Math.min(width, layout.formMaxWidth) - 2 * gutter
    : Math.min(CARD, width - 2 * gutter - PEEK);
  const photoWidth = PixelRatio.getPixelSizeForLayoutSize(card);
  return (
    <FlatList
      horizontal
      data={bookings}
      keyExtractor={(b) => `${b.kind}:${b.id}`}
      scrollEnabled={!single}
      showsHorizontalScrollIndicator={false}
      // A day rarely holds more than three: all of them are there for a screen reader.
      initialNumToRender={3}
      maxToRenderPerBatch={3}
      windowSize={3}
      snapToInterval={card + space.s5}
      decelerationRate="fast"
      // Edge to edge: the page's list keeps its gutter inside its content, so nothing cuts the cards
      // or their shadows at the margins.
      style={{ marginHorizontal: -gutter }}
      contentContainerStyle={{
        gap: space.s5,
        paddingHorizontal: gutter,
        paddingTop: space.s2,
        paddingBottom: space.s5,
      }}
      accessibilityLabel="Today"
      renderItem={({ item: b, index }) => {
        const title = b.title ?? kindWord(b.kind);
        const action = actionOf(b);
        const status = statusWord(b);
        // Unpaid: the button says what to do, so the line keeps the dates.
        const line = b.pending ? whenLine({ ...b, place: null }) : b.next;
        const { label, icon } =
          action === 'open' && b.pending ? { label: 'Finish paying' } : BUTTON[action];
        const run = () => {
          if (action === 'tickets') onShowTickets(b);
          else if (action === 'checkInCode') onShowCheckInCode(b);
          else onOpen(b);
        };
        return (
          <View
            style={{
              width: card,
              // Cards side by side end level, whatever their text takes.
              flexGrow: 1,
              borderRadius: radius.r4,
              borderCurve: 'continuous',
              backgroundColor: color.surface,
              ...elevation.e3,
            }}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={['Booking details', title, 'Today', b.place, line, status]
                .filter((s) => s !== null && s !== '')
                .join(', ')}
              onPress={() => {
                onOpen(b);
              }}
              style={({ pressed }) => ({ flexGrow: 1, opacity: pressed ? 0.85 : 1 })}
            >
              {b.imageUrl === null ? (
                <View style={[photoBox, { alignItems: 'center', justifyContent: 'center' }]}>
                  <Icon as={KIND_ICON[b.kind]} size="lg" tone="textSecondary" />
                </View>
              ) : (
                <Image
                  source={{ uri: thumbnailUrl(b.imageUrl, photoWidth) ?? b.imageUrl }}
                  transition={0}
                  contentFit="cover"
                  recyclingKey={b.id}
                  accessible={false}
                  style={photoBox}
                />
              )}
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
                  Today
                </Text>
              </View>
              {/* A set width: without one the list measured the card before a long name wrapped, and
                  the button hung out of its foot (large text, 2026-12-25). */}
              <View
                style={{
                  width: card,
                  paddingHorizontal: space.s5,
                  paddingTop: space.s5,
                  gap: space.s2,
                }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.s3 }}>
                  <Text variant="bodyStrong" numberOfLines={2} style={{ flex: 1 }}>
                    {title}
                  </Text>
                  <StatusPill tone={chipTone(b.tone)} label={status} size="sm" />
                </View>
                {b.place === null ? null : (
                  <Text variant="bodySm" tone="textSecondary" numberOfLines={1}>
                    {b.place}
                  </Text>
                )}
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s3 }}>
                  <Icon as={b.kind === 'event' ? Clock : Moon} size="sm" tone="textSecondary" />
                  <Text
                    variant="bodySm"
                    tone="textSecondary"
                    numberOfLines={2}
                    style={{ flexShrink: 1 }}
                  >
                    {line}
                  </Text>
                </View>
              </View>
            </Pressable>
            {/* The set width again, for the same reason: a label that wraps is measured wrapped. */}
            <View style={{ width: card, padding: space.s5 }}>
              <Button
                // One violet action on the page: the first card's, when there is something to do.
                variant={index === 0 && (action !== 'open' || b.pending) ? 'primary' : 'tonal'}
                label={label}
                accessibilityLabel={`${label}, ${title}`}
                onPress={run}
                {...(icon === undefined ? {} : { icon })}
              />
            </View>
          </View>
        );
      }}
    />
  );
}
