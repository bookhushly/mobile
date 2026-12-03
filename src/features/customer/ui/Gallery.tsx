import { Image } from 'expo-image';
import { BedDouble, Building2, Ticket, type LucideIcon } from 'lucide-react-native';
import { useState } from 'react';
import {
  FlatList,
  Pressable,
  View,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';

import type { ListingKind } from '@/features/customer/domain/discover';
import { color, layout, radius, space } from '@/shared/theme';
import { Icon, Text, useWide } from '@/shared/ui';

// Owner's picks (2026-11-15, second round, Mobbin): hotels and apartments after Airbnb's listing
// (the photo to the screen's top edge, a "1 / 20" counter that moves as you swipe, the page's sheet
// riding up over its foot); events after Luma (the poster as a rounded square card on a dark hero).
const RATIO: Record<ListingKind, number> = { hotel: 5 / 4, apartment: 5 / 4, event: 1 };

// With more than one photo, each takes 90 % of the width and the next one shows at the edge, so
// it's plain there is more to swipe (owner, 2026-12-03). One photo keeps the full width.
const PEEK_SHARE = 0.9;
const PEEK_GAP = space.s3;

const KIND_ICON: Record<ListingKind, LucideIcon> = {
  hotel: BedDouble,
  apartment: Building2,
  event: Ticket,
};

type Props = {
  kind: ListingKind;
  title: string;
  /** https only (D14), already filtered. */
  images: readonly string[];
  onOpen: (index: number) => void;
  /** Luma: a rounded card inside the page's gutters instead of edge to edge. */
  framed?: boolean;
  /** Space kept clear at the photo's foot (the sheet that rides over it), above the counter. */
  footInset?: number;
};

/** "2 / 12" (Airbnb), counting as the photos move; the photo's own label is what's spoken. */
export function Counter({
  index,
  total,
  lift = 0,
}: {
  index: number;
  total: number;
  lift?: number;
}) {
  return (
    <View
      pointerEvents="none"
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={{ position: 'absolute', right: space.s4, bottom: space.s4 + lift }}
    >
      <View
        style={{
          paddingHorizontal: space.s4,
          paddingVertical: space.s2,
          borderRadius: radius.rFull,
          backgroundColor: color.inverse,
        }}
      >
        <Text variant="labelSm" tone="onInverse" tabular testID="gallery-counter">
          {`${String(index + 1)} / ${String(total)}`}
        </Text>
      </View>
    </View>
  );
}

// Spec §3/§6, D14: a pager; a tap opens the full-screen viewer. No photo → a wash block with the
// kind's icon, never a stock image. No resize endpoint yet (BACKEND_STATUS §9): originals, at most
// ~3 at a time, ~4 once photos peek at 90 % (`initialNumToRender` 1, or 2 when the next one peeks;
// `windowSize` 3; perf review P4, re-checked 2026-12-03: profile on a low-end Android).
export function Gallery({ kind, title, images, onOpen, framed = false, footInset = 0 }: Props) {
  const [width, setWidth] = useState(0);
  const [index, setIndex] = useState(0);
  // Edge to edge (Expedia, Airbnb): the photo runs past the page gutters to the screen's sides.
  const gutter = useWide() ? layout.tabletGutter : layout.phoneGutter;
  const ratio = RATIO[kind];
  const many = images.length > 1;
  // Framed with several photos: each photo is its own rounded card, so the gap shows the hero.
  const rounded = { borderRadius: radius.r4, borderCurve: 'continuous' as const };
  const frame = framed
    ? { alignSelf: 'stretch' as const, aspectRatio: ratio, ...(many ? null : rounded) }
    : { alignSelf: 'stretch' as const, marginHorizontal: -gutter, aspectRatio: ratio };
  const onLayout = (e: LayoutChangeEvent) => {
    setWidth(e.nativeEvent.layout.width);
  };
  const itemWidth = many ? Math.round(width * PEEK_SHARE) : width;
  const step = many ? itemWidth + PEEK_GAP : width;
  const onSettle = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (width <= 0) return;
    const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
    // At the end the list can't scroll a full step: the last photo is the one in view.
    const atEnd = contentOffset.x >= contentSize.width - layoutMeasurement.width - 1;
    const i = atEnd ? images.length - 1 : Math.round(contentOffset.x / step);
    setIndex(Math.min(images.length - 1, Math.max(0, i)));
  };
  const overlay = many ? <Counter index={index} total={images.length} lift={footInset} /> : null;
  if (images.length === 0)
    return (
      <View
        testID="gallery-empty"
        style={[
          frame,
          {
            overflow: 'hidden',
            backgroundColor: color.wash,
            alignItems: 'center',
            justifyContent: 'center',
          },
        ]}
      >
        <Icon as={KIND_ICON[kind]} size="lg" tone="textMuted" />
        {overlay}
      </View>
    );
  return (
    <View
      testID="gallery"
      onLayout={onLayout}
      style={[frame, { overflow: 'hidden', backgroundColor: many ? undefined : color.wash }]}
    >
      {width > 0 ? (
        <FlatList
          horizontal
          pagingEnabled={!many}
          snapToInterval={many ? step : undefined}
          snapToAlignment="start"
          decelerationRate={many ? 'fast' : 'normal'}
          disableIntervalMomentum={many}
          data={images}
          keyExtractor={(u, i) => `${String(i)}:${u}`}
          showsHorizontalScrollIndicator={false}
          onMomentumScrollEnd={onSettle}
          getItemLayout={(_, i) => ({
            // The last photo has no gap after it.
            length: i === images.length - 1 ? itemWidth : step,
            offset: step * i,
            index: i,
          })}
          initialNumToRender={many ? 2 : 1}
          windowSize={3}
          renderItem={({ item, index: i }) => (
            <Pressable
              accessibilityRole="imagebutton"
              accessibilityLabel={`Photo ${String(i + 1)} of ${String(images.length)}, ${title}`}
              accessibilityHint="Opens full screen"
              onPress={() => {
                onOpen(i);
              }}
              testID={`gallery-photo-${String(i)}`}
              style={{ marginRight: many && i < images.length - 1 ? PEEK_GAP : 0 }}
            >
              <Image
                source={{ uri: item }}
                style={[
                  { width: itemWidth, height: width / ratio, backgroundColor: color.wash },
                  framed && many ? rounded : null,
                ]}
                contentFit="cover"
                cachePolicy="memory-disk"
                recyclingKey={item}
                transition={0}
              />
            </Pressable>
          )}
        />
      ) : null}
      {overlay}
    </View>
  );
}
