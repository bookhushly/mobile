import type { ReactNode } from 'react';
import { View } from 'react-native';

import { initials } from '@/features/customer/ui/initials';
import { FOLLOW_HINT } from '@/features/customer/ui/waitlistWords';
import { borderWidth, color, radius, space } from '@/shared/theme';
import { Text, useAnnounce, useDensity } from '@/shared/ui';

type Props = {
  name: string;
  /** The Follow pill (behind ORGANISER_FOLLOW_ENABLED); none: the card is information only. */
  follow?: { button: ReactNode; following: boolean; note: string | null };
};

/**
 * "Organised by", near the end of an event page as Eventbrite and Luma place it (Mobbin,
 * 2026-11-15): the organiser's initials in a circle (a named exception to the no-disc icon rule),
 * their name, and what they are; with following on, a Follow pill beside them and, until followed,
 * why ("Get told when they post a new event."). No followers count and no message button.
 */
export function OrganiserCard({ name, follow }: Props) {
  const d = useDensity();
  const size = d.minTarget + space.s5;
  const note = follow?.note ?? null;
  useAnnounce(note);
  return (
    <View
      testID="organiser"
      style={{
        gap: space.s3,
        padding: space.s5,
        borderRadius: radius.r4,
        borderCurve: 'continuous',
        borderWidth: borderWidth.hairline,
        borderColor: color.border,
      }}
    >
      {/* Large text: the pill drops under the name rather than squeezing it (it wraps once the
          name's half of the row and the pill no longer fit side by side). */}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.s5 }}>
        {/* The organiser is one stop for a screen reader; the pill is its own. */}
        <View
          accessible
          accessibilityLabel={`Organised by ${name}`}
          testID="organiser-info"
          style={{
            flexGrow: 1,
            flexShrink: 1,
            flexBasis: '50%',
            flexDirection: 'row',
            alignItems: 'center',
            gap: space.s5,
          }}
        >
          <View
            style={{
              width: size,
              height: size,
              borderRadius: radius.rFull,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: color.inverse,
            }}
          >
            <Text variant="bodyStrong" tone="onInverse" maxScale={1.2}>
              {initials(name, name)}
            </Text>
          </View>
          <View style={{ flex: 1, gap: space.s2 }}>
            <Text variant="bodyStrong">{name}</Text>
            <Text variant="bodySm" tone="textSecondary">
              Organiser
            </Text>
          </View>
        </View>
        {follow?.button}
      </View>
      {follow !== undefined && !follow.following ? (
        <Text variant="bodySm" tone="textSecondary" testID="organiser-hint">
          {FOLLOW_HINT}
        </Text>
      ) : null}
      {note !== null ? (
        <Text
          variant="bodySm"
          tone="textSecondary"
          accessibilityLiveRegion="polite"
          testID="organiser-note"
        >
          {note}
        </Text>
      ) : null}
    </View>
  );
}
