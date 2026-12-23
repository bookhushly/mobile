import { ChevronRight, MapPin } from 'lucide-react-native';
import { Pressable, ScrollView, View } from 'react-native';

import { amenityIcon } from '@/features/customer/ui/amenityIcon';
import { RatingLine, ratingSpoken } from '@/features/customer/ui/RatingLine';
import { color, layout, pressedOpacity, radius, space } from '@/shared/theme';
import { Divider, Icon, Text, useDensity, useWide } from '@/shared/ui';

/** How far the sheet rides up over the photo; the photo's counter sits above it. */
export const SHEET_OVERLAP = space.s7;

type Props = {
  title: string;
  /** The apartment's type ("Studio apartment"); null when it would only repeat the kind. */
  kindWord: string | null;
  /** "Lekki, Lagos"; null when unknown. */
  place: string | null;
  /** Apartments: "4 guests · 2 bedrooms · 1 bathroom". */
  specs: string | null;
  rating: { avg: number; count: number } | null;
  /** Hotels: "Breakfast included", "24-hour generator"…, shown as icon chips. */
  highlights?: readonly string[];
  /** The place line opens Maps; absent → plain text. */
  onOpenMap?: () => void;
  /** The score scrolls to the reviews; absent → plain. */
  onOpenReviews?: () => void;
};

/**
 * Owner's pick A (2026-12-03, after Booking.com and Expedia): the white sheet still rides over the
 * photo's foot, but its content reads left to right like a place, not a document title: an
 * apartment's type as a small line (never a bare "Hotel": owner, 2026-12-06), the name, the place with a pin (opens Maps), the green score badge with its word
 * and count (scrolls to reviews), then the top highlights as a row of icon chips.
 */
export function StayOverview({
  title,
  kindWord,
  place,
  specs,
  rating,
  highlights = [],
  onOpenMap,
  onOpenReviews,
}: Props) {
  const gutter = useWide() ? layout.tabletGutter : layout.phoneGutter;
  const d = useDensity();
  const placeLine =
    place === null ? null : (
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s2 }}>
        <Icon as={MapPin} size="sm" />
        <Text
          variant="bodySm"
          tone={onOpenMap !== undefined ? 'linkText' : 'textPrimary'}
          numberOfLines={1}
          style={[
            { flexShrink: 1 },
            onOpenMap !== undefined ? { textDecorationLine: 'underline' } : null,
          ]}
        >
          {place}
        </Text>
      </View>
    );
  const score =
    rating === null ? (
      <Text variant="bodySm" tone="textSecondary" testID="listing-rating">
        No reviews yet
      </Text>
    ) : (
      <RatingLine avg={rating.avg} count={rating.count} testID="listing-rating" />
    );
  return (
    <View
      style={{
        // The page's gap sits between the photo and this sheet; the sheet takes it back and rides
        // up over the photo's foot.
        marginTop: -(space.s5 + SHEET_OVERLAP),
        marginHorizontal: -gutter,
        paddingTop: space.s7,
        paddingHorizontal: gutter,
        borderTopLeftRadius: radius.r4,
        borderTopRightRadius: radius.r4,
        borderCurve: 'continuous',
        backgroundColor: color.surface,
        gap: space.s5,
      }}
    >
      <View style={{ gap: space.s2 }}>
        {kindWord !== null ? (
          <Text variant="labelSm" tone="textSecondary" testID="listing-kind">
            {kindWord}
          </Text>
        ) : null}
        <Text variant="warmTitleLg" accessibilityRole="header" testID="listing-title">
          {title}
        </Text>
      </View>
      {placeLine !== null || specs !== null ? (
        <View style={{ gap: space.s2 }}>
          {placeLine !== null && onOpenMap !== undefined ? (
            <Pressable
              accessibilityRole="link"
              accessibilityLabel={`${place ?? ''}, open in Maps`}
              onPress={onOpenMap}
              testID="listing-place"
              style={({ pressed }) => ({
                alignSelf: 'flex-start',
                minHeight: d.minTarget,
                justifyContent: 'center',
                opacity: pressed ? pressedOpacity : 1,
              })}
            >
              {placeLine}
            </Pressable>
          ) : placeLine !== null ? (
            <View testID="listing-place">{placeLine}</View>
          ) : null}
          {specs !== null ? (
            <Text variant="bodySm" tone="textSecondary" testID="listing-specs">
              {specs}
            </Text>
          ) : null}
        </View>
      ) : null}
      {rating !== null && onOpenReviews !== undefined ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={ratingSpoken(rating.avg, rating.count) ?? undefined}
          accessibilityHint="Shows the reviews"
          onPress={onOpenReviews}
          style={({ pressed }) => ({
            minHeight: d.minTarget,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            opacity: pressed ? pressedOpacity : 1,
          })}
        >
          {score}
          <Icon as={ChevronRight} size="sm" tone="textSecondary" />
        </Pressable>
      ) : (
        score
      )}
      {highlights.length > 0 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ marginHorizontal: -gutter }}
          contentContainerStyle={{ paddingHorizontal: gutter, gap: space.s3 }}
          testID="listing-highlights"
        >
          {highlights.map((h) => (
            <View
              key={h}
              accessible
              accessibilityLabel={h}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: space.s3,
                paddingHorizontal: space.s5,
                paddingVertical: space.s3,
                // A quiet wash, no outline: an outlined pill reads as something to tap.
                borderRadius: radius.rFull,
                backgroundColor: color.wash,
              }}
            >
              <Icon as={amenityIcon(h)} size="sm" />
              <Text variant="bodySm">{h}</Text>
            </View>
          ))}
        </ScrollView>
      ) : null}
      <View style={{ marginTop: space.s2 }}>
        <Divider />
      </View>
    </View>
  );
}
