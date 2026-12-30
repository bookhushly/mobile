import { useContext } from 'react';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import { EventPosters } from '@/features/customer/ui/EventPosters';
import { EventStage } from '@/features/customer/ui/EventStage';
import { layout, space } from '@/shared/theme';
import { useDensity, useWide } from '@/shared/ui';

/** How far the page's white sheet rides up over the hero's foot. */
export const EVENT_SHEET_OVERLAP = space.s7;

type Props = {
  title: string;
  images: readonly string[];
  onOpenPhoto: (index: number) => void;
};

/**
 * Event page H (owner, 2026-12-30, after Luma and Tix): the poster whole over its own blurred
 * photo, and nothing else. Back, Share and Save float over it; its name and the rest are on the
 * white sheet below.
 */
export function EventHero({ title, images, onOpenPhoto }: Props) {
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
        paddingTop: insets.top + space.s3 + d.minTarget + space.s5,
        paddingBottom: space.s7 + EVENT_SHEET_OVERLAP,
      }}
    >
      <EventPosters title={title} images={images} onOpen={onOpenPhoto} />
    </EventStage>
  );
}
