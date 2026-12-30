import type { ReactNode } from 'react';
import { View } from 'react-native';

import { initials } from '@/features/customer/ui/initials';
import { useStacked } from '@/features/customer/ui/useStacked';
import { FOLLOW_HINT } from '@/features/customer/ui/waitlistWords';
import { color, radius, space } from '@/shared/theme';
import { Text, useAnnounce } from '@/shared/ui';

type Props = {
  name: string;
  /** The Follow pill (behind ORGANISER_FOLLOW_ENABLED); none: the row is information only. */
  follow?: { button: ReactNode; following: boolean; note: string | null };
};

/**
 * Who hosts the event, under its name (owner, 2026-12-30, event page H): their initials as a small
 * avatar and "Hosted by"; with following on, a Follow pill beside them and, until followed, why.
 * No followers count, no message button.
 */
export function OrganiserCard({ name, follow }: Props) {
  const note = follow?.note ?? null;
  useAnnounce(note);
  // Large text or a narrow phone: the pill drops under the words instead of squeezing them.
  const stacked = useStacked();
  return (
    <View testID="organiser" style={{ gap: space.s2 }}>
      <View
        style={
          stacked
            ? { gap: space.s3, alignItems: 'flex-start' }
            : { flexDirection: 'row', alignItems: 'center', gap: space.s5 }
        }
      >
        <View
          accessible
          accessibilityLabel={`Hosted by ${name}`}
          style={{
            ...(stacked ? { alignSelf: 'stretch' } : { flex: 1 }),
            flexDirection: 'row',
            alignItems: 'center',
            gap: space.s3,
          }}
        >
          <View
            style={{
              width: space.s8,
              height: space.s8,
              borderRadius: radius.rFull,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: color.event.base,
            }}
          >
            <Text variant="labelSm" tone="onInverse" maxScale={1} numberOfLines={1}>
              {initials(name, name)}
            </Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text variant="body" tone="textSecondary">
              Hosted by <Text variant="bodyStrong">{name}</Text>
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
