import { Image } from 'expo-image';
import { PixelRatio, useWindowDimensions, View } from 'react-native';

import type { StaySummary } from '@/features/customer/domain/checkout/reviewText';
import { spokenNaira } from '@/features/customer/ui/PriceTag';
import { usePosterPhoto } from '@/features/customer/ui/usePosterPhoto';
import { useStacked } from '@/features/customer/ui/useStacked';
import { shortDate } from '@/shared/lib/lagosDay';
import { borderWidth, cardSize, color, largeTextScale, radius, space } from '@/shared/theme';
import { formatNaira, Skeleton, Text } from '@/shared/ui';

const PHOTO = cardSize.rowImage;
/** One line of the amount, so the card doesn't grow when it comes. */
const TOTAL_LINE = 28;

export type PayStayFacts = {
  title: string;
  image: string | null;
  /** Null when the dates aren't known: the name and the total still show. */
  stay: StaySummary | null;
  /** What Pay will take. Undefined while it is being worked out; null when it isn't known. */
  total: number | null | undefined;
  /** The service charge couldn't be read: the total is without it. */
  withoutCharge: boolean;
};

function Photo({ uri }: { uri: string }) {
  const { source, failed, onError } = usePosterPhoto(
    uri,
    PixelRatio.getPixelSizeForLayoutSize(PHOTO),
  );
  if (failed) return null;
  return (
    <Image
      testID="pay-stay-photo"
      source={source}
      contentFit="cover"
      cachePolicy="memory-disk"
      accessible={false}
      onError={onError}
      style={{
        width: PHOTO,
        height: PHOTO,
        borderRadius: radius.r3,
        backgroundColor: color.wash,
      }}
    />
  );
}

function Day({ label, date, large }: { label: string; date: string; large: boolean }) {
  return (
    <View
      accessible
      accessibilityLabel={`${label}, ${date}`}
      style={{ flexGrow: 1, flexBasis: large ? 'auto' : 0 }}
    >
      <Text variant="bodySm" tone="textSecondary">
        {label}
      </Text>
      <Text variant="bodyStrong">{date}</Text>
    </View>
  );
}

/** What they are paying for, for a hotel or an apartment: the place, the dates and the total. */
export function PayStay({ title, image, stay, total, withoutCharge }: PayStayFacts) {
  const stacked = useStacked();
  const { fontScale } = useWindowDimensions();
  const large = fontScale >= largeTextScale;
  const ruled = {
    marginHorizontal: space.s5,
    paddingVertical: space.s5,
    borderTopWidth: borderWidth.hairline,
    borderTopColor: color.border,
  };
  return (
    <View
      testID="pay-stay"
      style={{
        borderWidth: borderWidth.hairline,
        borderColor: color.border,
        borderRadius: radius.r4,
        borderCurve: 'continuous',
      }}
    >
      <View
        style={{
          flexDirection: stacked ? 'column' : 'row',
          alignItems: stacked ? 'flex-start' : 'center',
          gap: space.s5,
          padding: space.s5,
        }}
      >
        {image === null ? null : <Photo key={image} uri={image} />}
        <View
          accessible
          accessibilityLabel={[title, stay?.room, stay?.party].filter((s) => s != null).join(', ')}
          style={{ gap: space.s2, ...(stacked ? { alignSelf: 'stretch' } : { flex: 1 }) }}
        >
          {/* Hanken: a payment page has no warm headings (DESIGN_SYSTEM §3). */}
          <Text variant="title" numberOfLines={3}>
            {title}
          </Text>
          {stay === null ? null : (
            <View>
              {stay.room === null ? null : (
                <Text variant="bodySm" tone="textSecondary" numberOfLines={2}>
                  {stay.room}
                </Text>
              )}
              <Text variant="bodySm" tone="textSecondary">
                {stay.party}
              </Text>
            </View>
          )}
        </View>
      </View>
      {stay === null ? null : (
        <View
          style={{
            ...ruled,
            flexDirection: large ? 'column' : 'row',
            gap: large ? space.s3 : space.s5,
          }}
        >
          <Day label="Check in" date={shortDate(stay.checkIn)} large={large} />
          {large ? null : (
            <View style={{ width: borderWidth.hairline, backgroundColor: color.border }} />
          )}
          <Day label="Check out" date={shortDate(stay.checkOut)} large={large} />
        </View>
      )}
      {total === null ? null : (
        <View
          accessible
          accessibilityLabel={
            total === undefined
              ? 'Total, loading'
              : `Total, ${spokenNaira(total)}${withoutCharge ? ', plus any service charge' : ''}`
          }
          style={{
            ...ruled,
            flexDirection: 'row',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: space.s3,
          }}
        >
          <View style={{ flexShrink: 1 }}>
            <Text variant="body">Total</Text>
            {withoutCharge ? (
              <Text variant="bodySm" tone="textSecondary">
                Plus any service charge
              </Text>
            ) : null}
          </View>
          {total === undefined ? (
            <Skeleton width={PHOTO} height={TOTAL_LINE * fontScale} />
          ) : (
            <Text variant="title" tabular testID="pay-stay-total">
              {formatNaira(total)}
            </Text>
          )}
        </View>
      )}
    </View>
  );
}
