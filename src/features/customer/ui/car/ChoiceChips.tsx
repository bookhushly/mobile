import { Pressable, View } from 'react-native';

import { borderWidth, color, radius, space } from '@/shared/theme';
import { Text, useDensity } from '@/shared/ui';

type Props<T extends string> = {
  /** The group's spoken name ("Pick-up time"). */
  label: string;
  value: T | null;
  options: readonly { value: T; label: string }[];
  /** Tapping the chosen chip again clears it, unless `clearable` is false (a required answer). */
  onChange: (v: T | null) => void;
  clearable?: boolean;
  testID?: string;
};

// Abstract choices stay chips (owner, 2026-11-23); they wrap so every option is in view. Chosen is
// the violet wash with a violet 700 outline, as FilterChips (the app's one selected look).
export function ChoiceChips<T extends string>({
  label,
  value,
  options,
  onChange,
  clearable = true,
  testID,
}: Props<T>) {
  const d = useDensity();
  return (
    <View
      testID={testID}
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      style={{ flexDirection: 'row', flexWrap: 'wrap', gap: d.targetGap }}
    >
      {options.map((o) => {
        const checked = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="radio"
            accessibilityLabel={o.label}
            accessibilityState={{ checked }}
            onPress={() => {
              onChange(checked ? (clearable ? null : o.value) : o.value);
            }}
            style={{
              minHeight: d.minTarget,
              justifyContent: 'center',
              paddingHorizontal: space.s5 - (checked ? borderWidth.thick - borderWidth.hairline : 0),
              borderRadius: radius.rFull,
              backgroundColor: checked ? color.selectedWash : color.surface,
              borderWidth: checked ? borderWidth.thick : borderWidth.hairline,
              borderColor: checked ? color.selectedText : color.borderStrong,
            }}
          >
            <Text variant="label" maxScale={1.3}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
