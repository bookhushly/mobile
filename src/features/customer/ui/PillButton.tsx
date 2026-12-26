import type { LucideIcon } from 'lucide-react-native';

import { color, radius, space } from '@/shared/theme';
import { Icon, Inline, PressableScale, Text } from '@/shared/ui';

const HEIGHT = 40;
const WIDE_HEIGHT = 48;
/** The pill is 40 tall; the slop makes the target 48 (DESIGN_SYSTEM: targets ≥ 48). */
const SLOP = (48 - HEIGHT) / 2;

type Props = {
  label: string;
  /** What a screen reader says, when the short label needs its context. */
  accessibilityLabel?: string;
  onPress: () => void;
  disabled?: boolean;
  icon?: LucideIcon;
  testID?: string;
  /** Fills its row with its neighbour, 48 tall, or takes its own row when both don't fit. */
  wide?: boolean;
  /** What a tap does beyond the label ("Opens maps"). */
  accessibilityHint?: string;
};

/** The small filled grey action inside a row, the size of "See all". */
export function PillButton({
  label,
  onPress,
  disabled = false,
  icon,
  wide = false,
  accessibilityHint,
  accessibilityLabel,
  testID,
}: Props) {
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      testID={testID}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={wide ? 0 : SLOP}
      style={({ pressed }) => ({
        ...(wide ? { flexGrow: 1 } : { alignSelf: 'flex-start' as const }),
        minHeight: wide ? WIDE_HEIGHT : HEIGHT,
        justifyContent: 'center',
        paddingHorizontal: space.s5,
        borderRadius: radius.rFull,
        backgroundColor: pressed ? color.border : color.wash,
      })}
    >
      <Inline gap="s3" justify={wide ? 'center' : undefined}>
        {icon === undefined ? null : <Icon as={icon} size="sm" />}
        <Text
          variant="label"
          tone={disabled ? 'textMuted' : 'textPrimary'}
          maxScale={1.3}
          style={{ flexShrink: 1 }}
        >
          {label}
        </Text>
      </Inline>
    </PressableScale>
  );
}
