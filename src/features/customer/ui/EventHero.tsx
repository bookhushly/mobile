import { useContext } from 'react';
import { View } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import { EventPosters } from '@/features/customer/ui/EventPosters';
import { EventStage } from '@/features/customer/ui/EventStage';
import { layout, space } from '@/shared/theme';
import { Text, useDensity, useWide } from '@/shared/ui';

/** How far the page's white sheet rides up over the hero's foot. */
export const EVENT_SHEET_OVERLAP = space.s7;
/** Longer names step down a size, so the poster stays on the first screen. */
const LONG_NAME = 24;

type Props = {
  title: string;
  /** "In 5 days, Ada"; null once it is over. */
  soon: string | null;
  images: readonly string[];
  onOpenPhoto: (index: number) => void;
  /** Where the posters start: from there the floating header needs its white bar. */
  onPostersAt?: (y: number) => void;
};

/**
 * Event page F (owner, 2026-12-26): the name first, how soon it is for this person, then the
 * poster whole over its own blurred photo. Back, Share and Save float over it; everything else is
 * on the white sheet below.
 */
export function EventHero({ title, soon, images, onOpenPhoto, onPostersAt }: Props) {
  const d = useDensity();
  const insets = useContext(SafeAreaInsetsContext) ?? { top: 0 };
  const gutter = useWide() ? layout.tabletGutter : layout.phoneGutter;
  return (
    <EventStage
      testID="event-hero"
      image={images[0] ?? null}
      style={{
        marginHorizontal: -gutter,
        paddingHorizontal: gutter,
        // Clear of the floating buttons.
        paddingTop: insets.top + space.s2 + d.minTarget + space.s7,
        paddingBottom: space.s9 + EVENT_SHEET_OVERLAP,
        gap: space.s8,
      }}
    >
      <View style={{ gap: space.s2, paddingHorizontal: space.s3 }}>
        <Text
          variant={title.length > LONG_NAME ? 'warmDisplay' : 'warmHero'}
          tone="onInverse"
          align="center"
          accessibilityRole="header"
          testID="listing-title"
        >
          {title}
        </Text>
        {soon !== null ? (
          <Text variant="headline" tone="onEvent" align="center" testID="event-soon">
            {soon}
          </Text>
        ) : null}
      </View>
      <View
        onLayout={(e) => {
          onPostersAt?.(e.nativeEvent.layout.y);
        }}
      >
        <EventPosters title={title} images={images} onOpen={onOpenPhoto} />
      </View>
    </EventStage>
  );
}
