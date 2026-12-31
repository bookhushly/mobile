import { ChevronRight, type LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { borderWidth, color, space } from '@/shared/theme';
import { Icon, Text, useDensity } from '@/shared/ui';

export type FactRowProps = {
  icon?: LucideIcon;
  /** Instead of an icon (the customer's picture). */
  leading?: ReactNode;
  title: string;
  sub?: string | null;
  right?: ReactNode;
  /** Under the title instead of beside it, when it is too long to share the line. */
  below?: ReactNode;
  /** Opens a page: the row takes a chevron. */
  onPress?: () => void;
  /** What a screen reader says, when the title and line aren't right on their own. */
  spoken?: string;
  /** A hairline under the row (another one follows). */
  ruled?: boolean;
  testID?: string;
};

/** One fact on a booking's page: a bare icon, what it is, and a quiet line under it. */
export function FactRow({
  icon,
  leading,
  title,
  sub = null,
  right,
  below,
  onPress,
  spoken,
  ruled = false,
  testID,
}: FactRowProps) {
  const d = useDensity();
  const label = spoken ?? [title, sub].filter((s) => s !== null).join(', ');
  const style = {
    minHeight: d.rowMin,
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: space.s5,
    paddingVertical: space.s3,
    borderBottomWidth: ruled ? borderWidth.hairline : 0,
    borderBottomColor: color.border,
  };
  const body = (
    <>
      {icon === undefined ? leading : <Icon as={icon} size="md" />}
      <View style={{ flex: 1 }}>
        <Text variant="bodyStrong">{title}</Text>
        {below}
        {sub === null ? null : (
          <Text variant="bodySm" tone="textSecondary">
            {sub}
          </Text>
        )}
      </View>
      {right}
    </>
  );
  if (onPress === undefined)
    return (
      <View testID={testID} accessible accessibilityLabel={label} style={style}>
        {body}
      </View>
    );
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [style, { backgroundColor: pressed ? color.wash : undefined }]}
    >
      {body}
      <Icon as={ChevronRight} size="sm" tone="textSecondary" />
    </Pressable>
  );
}
