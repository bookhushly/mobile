import type { LucideIcon } from 'lucide-react-native';
import { View } from 'react-native';

import type { Moment } from '@/features/customer/domain/bookingMoment';
import { PillButton } from '@/features/customer/ui/PillButton';
import { useStacked } from '@/features/customer/ui/useStacked';
import { color, elevation, radius, space } from '@/shared/theme';
import { Text } from '@/shared/ui';

/** "Check-in", "Sat 23 Jan · from 2:00 pm": the day large, the time under it. */
export type When = { label: string; value: string };
export type CardAction = { label: string; icon: LucideIcon; onPress: () => void; hint?: string };

type Props = {
  moment: Pick<Moment, 'heading' | 'sub'>;
  /** One or two dates; the second sits at the right. */
  when: readonly When[];
  /** Two at most; none leaves the row out. */
  actions: readonly CardAction[];
};

// The card that leads a booking (owner, 2026-12-26, Booking details A): it speaks to the person,
// changes as the day gets closer, and holds the dates and the one or two things to do now.
export function MomentCard({ moment, when, actions }: Props) {
  const stacked = useStacked();
  return (
    <View
      testID="booking-moment"
      style={{
        gap: space.s5,
        padding: space.s5,
        borderRadius: radius.r4,
        borderCurve: 'continuous',
        backgroundColor: color.surface,
        ...elevation.e3,
      }}
    >
      <View>
        <Text variant="headline" accessibilityRole="header">
          {moment.heading}
        </Text>
        {moment.sub === null ? null : (
          <Text variant="bodySm" tone="textSecondary">
            {moment.sub}
          </Text>
        )}
      </View>
      <View
        accessible
        accessibilityLabel={when.map((w) => `${w.label}, ${w.value}`).join('. ')}
        style={{
          flexDirection: stacked ? 'column' : 'row',
          justifyContent: 'space-between',
          gap: space.s5,
        }}
      >
        {when.map((w, i) => {
          const [day, ...time] = w.value.split(' · ');
          const align = i === 0 || stacked ? 'left' : 'right';
          return (
            <View key={w.label}>
              <Text variant="bodySm" tone="textSecondary" align={align}>
                {w.label}
              </Text>
              <Text variant="headline" align={align}>
                {day}
              </Text>
              {time.length === 0 ? null : (
                <Text variant="bodySm" align={align}>
                  {time.join(' · ')}
                </Text>
              )}
            </View>
          );
        })}
      </View>
      {actions.length === 0 ? null : (
        // Narrow phones and large text: the second button takes its own row, never two lines.
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s3 }}>
          {actions.map((a) => (
            <PillButton
              key={a.label}
              wide
              icon={a.icon}
              label={a.label}
              accessibilityHint={a.hint}
              onPress={a.onPress}
            />
          ))}
        </View>
      )}
    </View>
  );
}
