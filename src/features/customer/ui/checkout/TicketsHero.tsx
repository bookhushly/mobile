import { useContext } from 'react';
import { View } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import { TicketFan } from '@/features/customer/ui/checkout/TicketFan';
import { EVENT_SHEET_OVERLAP } from '@/features/customer/ui/EventHero';
import { EventStage } from '@/features/customer/ui/EventStage';
import { layout, space } from '@/shared/theme';
import { Text, useDensity, useWide } from '@/shared/ui';
import { FocusStatusBar } from '@/shared/ui/FocusStatusBar';

type Props = {
  title: string;
  image: string | null;
  total: number;
  vip: number;
  words: string;
};

/** The top of Choose tickets: the event's photo, blurred, with their tickets gathering on it. */
export function TicketsHero({ title, image, total, vip, words }: Props) {
  const d = useDensity();
  const insets = useContext(SafeAreaInsetsContext) ?? { top: 0 };
  const gutter = useWide() ? layout.tabletGutter : layout.phoneGutter;
  return (
    <EventStage
      testID="tickets-hero"
      image={image}
      style={{
        marginHorizontal: -gutter,
        paddingTop: insets.top + space.s2,
        gap: space.s7,
        marginBottom: -EVENT_SHEET_OVERLAP,
      }}
    >
      <FocusStatusBar style="light" />
      {/* On the floating Back button's line, clear of it on both sides. */}
      <View
        style={{
          minHeight: d.minTarget,
          justifyContent: 'center',
          paddingHorizontal: gutter + d.minTarget + space.s3,
        }}
      >
        <Text variant="headline" tone="onInverse" align="center" accessibilityRole="header">
          Choose tickets
        </Text>
      </View>
      <TicketFan title={title} image={image} total={total} vip={vip} words={words} />
    </EventStage>
  );
}
