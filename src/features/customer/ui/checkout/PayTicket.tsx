import { Image } from 'expo-image';
import { useState } from 'react';
import { PixelRatio, StyleSheet, View } from 'react-native';
import Svg, { Line, Path } from 'react-native-svg';

import { ticketPath } from '@/features/customer/domain/checkout/payWords';
import { fitWhole } from '@/features/customer/domain/eventPage';
import { spokenNaira } from '@/features/customer/ui/PriceTag';
import { usePosterPhoto, usePosterPixels } from '@/features/customer/ui/usePosterPhoto';
import { useStacked } from '@/features/customer/ui/useStacked';
import { borderWidth, color, radius, space } from '@/shared/theme';
import { formatNaira, Text } from '@/shared/ui';

/** A poster is shown whole inside this; a stay's photo fills a square of its width. */
const PHOTO = { width: 128, height: 160 };
const BITE = space.s7 / 2;
const DASH_INSET = 20;

export type PayTicketFacts = {
  event: boolean;
  title: string;
  when: string;
  place: string | null;
  image: string | null;
  /** "2 Regular tickets", or the room and guests. */
  what: string | null;
  sub: string | null;
  /** Null until the booking has loaded. */
  total: number | null;
};

function Photo({ uri, event }: { uri: string; event: boolean }) {
  // An event's poster was already loaded on its own page; a stay's photo is only seen small.
  const poster = usePosterPixels();
  const small = PixelRatio.getPixelSizeForLayoutSize(PHOTO.width);
  const { ratio, failed, ...photo } = usePosterPhoto(uri, event ? poster : small);
  if (failed) return null;
  const size = event
    ? fitWhole(ratio ?? PHOTO.width / PHOTO.height, PHOTO)
    : { width: PHOTO.width, height: PHOTO.width };
  return (
    <Image
      {...photo}
      testID="pay-ticket-photo"
      contentFit={event ? 'contain' : 'cover'}
      cachePolicy="memory-disk"
      accessible={false}
      style={{ ...size, borderRadius: radius.r3, backgroundColor: color.wash }}
    />
  );
}

/**
 * What they are paying for, as the ticket itself (owner, 2026-12-26, Review and pay A). It stays
 * put while the words under it change. Drawn, so the bites show the photo behind it.
 */
export function PayTicket({ event, title, when, place, image, what, sub, total }: PayTicketFacts) {
  const stacked = useStacked();
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [tear, setTear] = useState<number | null>(null);
  const drawn = size !== null && tear !== null;
  return (
    <View
      testID="pay-ticket"
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        setSize({ w: width, h: height });
      }}
      style={{
        padding: space.s5,
        borderRadius: radius.r4,
        borderCurve: 'continuous',
        // Until it has been measured (one frame), a plain card.
        backgroundColor: drawn ? undefined : color.surface,
      }}
    >
      {drawn ? (
        <Svg
          width={size.w}
          height={size.h}
          style={StyleSheet.absoluteFill}
          pointerEvents="none"
          accessible={false}
        >
          <Path d={ticketPath(size.w, size.h, tear, radius.r4, BITE)} fill={color.surface} />
          <Line
            x1={DASH_INSET}
            x2={size.w - DASH_INSET}
            y1={tear}
            y2={tear}
            stroke={color.borderStrong}
            strokeWidth={borderWidth.thick}
            strokeDasharray="6 5"
          />
        </Svg>
      ) : null}
      <View
        style={{
          flexDirection: stacked ? 'column' : 'row',
          alignItems: stacked ? 'flex-start' : 'center',
          gap: space.s5,
        }}
      >
        {image === null ? null : <Photo key={image} uri={image} event={event} />}
        <View
          accessible
          accessibilityLabel={[title, when, place].filter((s) => s !== null && s !== '').join(', ')}
          style={{ gap: space.s3, ...(stacked ? { alignSelf: 'stretch' } : { flex: 1 }) }}
        >
          {/* Hanken: a payment page has no warm headings (DESIGN_SYSTEM §3). */}
          <Text variant="title" numberOfLines={3}>
            {title}
          </Text>
          <View>
            {when === '' ? null : <Text variant="bodyStrong">{when}</Text>}
            {place === null ? null : (
              <Text variant="bodySm" tone="textSecondary" numberOfLines={2}>
                {place}
              </Text>
            )}
          </View>
        </View>
      </View>
      <View
        testID="pay-ticket-tear"
        onLayout={(e) => {
          const { y, height } = e.nativeEvent.layout;
          setTear(y + height / 2);
        }}
        style={{ height: space.s7, marginVertical: space.s3 }}
      />
      <View
        accessible
        accessibilityLabel={[what, sub, total === null ? null : spokenNaira(total)]
          .filter((s) => s !== null)
          .join(', ')}
        style={{
          flexDirection: 'row',
          flexWrap: 'wrap',
          alignItems: 'flex-end',
          justifyContent: 'space-between',
          gap: space.s5,
        }}
      >
        <View style={{ flexShrink: 1 }}>
          {what === null ? null : <Text variant="bodyStrong">{what}</Text>}
          {sub === null ? null : (
            <Text variant="bodySm" tone="textSecondary" tabular>
              {sub}
            </Text>
          )}
        </View>
        {total === null ? null : (
          <Text variant="titleLg" tabular>
            {formatNaira(total)}
          </Text>
        )}
      </View>
    </View>
  );
}
