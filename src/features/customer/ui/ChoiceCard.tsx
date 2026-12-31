import { Check, type LucideIcon } from 'lucide-react-native';
import { Pressable, View } from 'react-native';

import { borderWidth, color, radius, space } from '@/shared/theme';
import { Icon, Text } from '@/shared/ui';

const MARK = 24;

/** Chosen, app-wide: the violet wash with a 2 pt outline. The padding gives the border back. */
export const choiceOutline = (chosen: boolean, pressed: boolean) => ({
  borderWidth: chosen ? borderWidth.thick : borderWidth.hairline,
  borderColor: chosen ? color.selectedText : color.borderStrong,
  backgroundColor: chosen ? color.selectedWash : pressed ? color.wash : color.surface,
});
export const choiceInside = (padding: number, chosen: boolean) =>
  padding - (chosen ? borderWidth.thick - borderWidth.hairline : 0);

type Props = {
  icon: LucideIcon;
  name: string;
  line: string;
  chosen: boolean;
  /** Busy: still looks as it did. */
  disabled: boolean;
  /** Can't be picked at all; `line` says why. */
  off?: boolean;
  onPress: () => void;
  testID?: string;
};

/** One way to pay, in a group of them. */
export function ChoiceCard({ icon, name, line, chosen, disabled, off = false, ...p }: Props) {
  const stopped = disabled || off;
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={`${name}, ${line}`}
      accessibilityState={{ checked: chosen, disabled: stopped }}
      disabled={stopped}
      onPress={p.onPress}
      testID={p.testID}
      style={({ pressed }) => ({
        flexDirection: 'row',
        gap: space.s5,
        padding: choiceInside(space.s5, chosen),
        borderRadius: radius.r4,
        borderCurve: 'continuous',
        ...choiceOutline(chosen, pressed || off),
      })}
    >
      <Icon as={icon} size="md" tone={off ? 'textSecondary' : 'textPrimary'} />
      <View style={{ flex: 1 }}>
        <Text variant="bodyStrong" tone={off ? 'textSecondary' : 'textPrimary'} tabular>
          {name}
        </Text>
        <Text variant="bodySm" tone="textSecondary" tabular>
          {line}
        </Text>
      </View>
      {off ? null : (
        <View
          style={{
            width: MARK,
            height: MARK,
            borderRadius: radius.rFull,
            alignItems: 'center',
            justifyContent: 'center',
            borderWidth: chosen ? 0 : borderWidth.thick,
            borderColor: color.borderStrong,
            backgroundColor: chosen ? color.selectedText : undefined,
          }}
        >
          {chosen ? <Icon as={Check} size="xs" tone="onAction" strokeWidth={2.5} /> : null}
        </View>
      )}
    </Pressable>
  );
}
