import type { LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { View } from 'react-native';

import { useStacked } from '@/features/customer/ui/useStacked';
import { iconSize, space } from '@/shared/theme';
import { Icon, Text, useDensity } from '@/shared/ui';

type Props = {
  icon?: LucideIcon;
  /** Instead of an icon (the organiser's initials). */
  leading?: ReactNode;
  title: string;
  sub?: string | null;
  /** A link or button at the end; its own stop for a screen reader. */
  action?: ReactNode;
  /** What a screen reader says for the words. */
  spoken?: string;
  /** Under the row's words (a hint, a result). */
  children?: ReactNode;
  testID?: string;
};

/** One line of an event's "Good to know": a bare icon, the fact, a quiet line, and what to do. */
export function EventFact({
  icon,
  leading,
  title,
  sub = null,
  action,
  spoken,
  children,
  testID,
}: Props) {
  const d = useDensity();
  // Large text or a narrow phone: the link drops under the words instead of squeezing them.
  const stacked = useStacked();
  return (
    <View
      testID={testID}
      style={{
        minHeight: d.rowMin,
        justifyContent: 'center',
        gap: space.s2,
        paddingVertical: space.s3,
      }}
    >
      <View
        style={
          stacked
            ? { gap: space.s2, alignItems: 'flex-start' }
            : { flexDirection: 'row', alignItems: 'center', gap: space.s5 }
        }
      >
        <View
          accessible
          accessibilityLabel={spoken ?? [title, sub].filter((s) => s !== null).join(', ')}
          style={{
            ...(stacked ? { alignSelf: 'stretch' } : { flex: 1 }),
            flexDirection: 'row',
            alignItems: 'center',
            gap: space.s5,
          }}
        >
          <View style={{ width: iconSize.md, alignItems: 'center' }}>
            {icon === undefined ? (
              // Wide initials (WM) may run into the space beside the column; they are never cut.
              <View style={{ marginHorizontal: -space.s3 }}>{leading}</View>
            ) : (
              <Icon as={icon} size="md" />
            )}
          </View>
          <View style={{ flex: 1 }}>
            <Text variant="bodyStrong">{title}</Text>
            {sub === null ? null : (
              <Text variant="bodySm" tone="textSecondary">
                {sub}
              </Text>
            )}
          </View>
        </View>
        {action}
      </View>
      {children}
    </View>
  );
}
