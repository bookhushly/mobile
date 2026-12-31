import { Image } from 'expo-image';
import { Ticket } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import {
  FlatList,
  PixelRatio,
  Pressable,
  useWindowDimensions,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';

import { fitWhole } from '@/features/customer/domain/eventPage';
import { usePosterPhoto } from '@/features/customer/ui/usePosterPhoto';
import { color, layout, radius, space } from '@/shared/theme';
import { Icon, Text, useWide } from '@/shared/ui';

/** A poster's usual shape, until the picture says otherwise. */
const POSTER = 4 / 5;
/** The tallest a poster gets, as a share of the screen's width. */
const TALL = 0.93;
/** A wide picture may shorten the space held for it only this soon after the page opens. */
const SETTLE_MS = 2000;

type Size = { width: number; height: number };
type PhotoProps = {
  uri: string;
  label: string;
  box: Size;
  onPress: () => void;
  onRatio?: (ratio: number) => void;
  testID: string;
};

function WholePhoto({ uri, label, box, onPress, onRatio, testID }: PhotoProps) {
  const pixels = PixelRatio.getPixelSizeForLayoutSize(box.width);
  const { ratio, failed, ...photo } = usePosterPhoto(uri, pixels, onRatio);
  const size = fitWhole(ratio ?? POSTER, box);
  // Its place while it loads, and what stands there if it never does.
  const frame = {
    ...size,
    borderRadius: radius.r4,
    borderCurve: 'continuous' as const,
    overflow: 'hidden' as const,
    backgroundColor: color.event.base,
  };
  if (failed)
    return (
      <View
        testID={`${testID}-failed`}
        accessible
        accessibilityRole="image"
        accessibilityLabel={`${label}, couldn’t load`}
        style={[frame, { alignItems: 'center', justifyContent: 'center' }]}
      >
        <Icon as={Ticket} size="xl" tone="onInverse" />
      </View>
    );
  return (
    <Pressable
      accessibilityRole="imagebutton"
      accessibilityLabel={label}
      accessibilityHint="Opens full screen"
      onPress={onPress}
      testID={testID}
      style={frame}
    >
      <Image
        {...photo}
        priority="high"
        contentFit="contain"
        cachePolicy="memory-disk"
        transition={0}
        style={size}
      />
    </Pressable>
  );
}

type Props = {
  title: string;
  /** https only (D14), already filtered. */
  images: readonly string[];
  onOpen: (index: number) => void;
};

/**
 * The event's posters, each shown whole (owner, 2026-12-26: organisers upload posters, so nothing
 * is cropped or faded). One is centred; several swipe, the next one showing at the edge.
 */
export function EventPosters({ title, images, onOpen }: Props) {
  const { width: screen } = useWindowDimensions();
  const gutter = useWide() ? layout.tabletGutter : layout.phoneGutter;
  const page = Math.min(screen, layout.formMaxWidth);
  const box: Size = { width: page - gutter * 2, height: Math.round(Math.min(page, 440) * TALL) };
  const [index, setIndex] = useState(0);
  const [height, setHeight] = useState(box.height);
  const settled = useRef(false);
  useEffect(() => {
    const timer = setTimeout(() => {
      settled.current = true;
    }, SETTLE_MS);
    return () => {
      clearTimeout(timer);
    };
  }, []);
  const first = images[0];
  if (first === undefined)
    return (
      <View testID="gallery-empty" style={{ alignItems: 'center', paddingVertical: space.s10 }}>
        <Icon as={Ticket} size="xl" tone="onInverse" />
      </View>
    );
  if (images.length === 1)
    return (
      <View
        testID="gallery"
        style={{
          height: Math.min(height, box.height),
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <WholePhoto
          uri={first}
          label={`Photo 1 of 1, ${title}`}
          box={box}
          onPress={() => {
            onOpen(0);
          }}
          onRatio={(ratio) => {
            // Later than this the page may be under a thumb: it keeps its space and nothing moves.
            if (!settled.current) setHeight(fitWhole(ratio, box).height);
          }}
          testID="gallery-photo-0"
        />
      </View>
    );
  const slide: Size = { width: fitWhole(POSTER, box).width, height: box.height };
  const step = slide.width + space.s5;
  const side = Math.round((page - slide.width) / 2);
  const onSettle = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const i = Math.round(e.nativeEvent.contentOffset.x / step);
    setIndex(Math.min(images.length - 1, Math.max(0, i)));
  };
  return (
    <View style={{ gap: space.s5 }}>
      <FlatList
        testID="gallery"
        horizontal
        data={images}
        keyExtractor={(u, i) => `${String(i)}:${u}`}
        style={{ marginHorizontal: -gutter }}
        contentContainerStyle={{ paddingHorizontal: side, gap: space.s5 }}
        showsHorizontalScrollIndicator={false}
        snapToInterval={step}
        decelerationRate="fast"
        disableIntervalMomentum
        onMomentumScrollEnd={onSettle}
        getItemLayout={(_, i) => ({ length: slide.width, offset: side + step * i, index: i })}
        initialNumToRender={2}
        windowSize={3}
        renderItem={({ item, index: i }) => (
          <View style={{ ...slide, alignItems: 'center', justifyContent: 'center' }}>
            <WholePhoto
              uri={item}
              label={`Photo ${String(i + 1)} of ${String(images.length)}, ${title}`}
              box={slide}
              onPress={() => {
                onOpen(i);
              }}
              testID={`gallery-photo-${String(i)}`}
            />
          </View>
        )}
      />
      {/* Each photo's own label is what is spoken. */}
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Text variant="labelSm" tone="onInverse" align="center" tabular testID="gallery-counter">
          {`${String(index + 1)} of ${String(images.length)}`}
        </Text>
      </View>
    </View>
  );
}
