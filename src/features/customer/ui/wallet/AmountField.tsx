import { TextInput, useWindowDimensions, View } from 'react-native';

import { tidyAmount } from '@/features/customer/domain/balance/amount';
import { borderWidth, color, space, typeVariants } from '@/shared/theme';
import { fontFamily } from '@/shared/theme/fonts';
import { Text, useAnnounce } from '@/shared/ui';

const type = typeVariants.displayLg;

type Props = {
  value: string;
  onChange: (text: string) => void;
  hint: string;
  wrong: boolean;
};

/** The amount, large and in the middle, with its commas put in while it is typed. */
export function AmountField({ value, onChange, hint, wrong }: Props) {
  const scale = Math.min(useWindowDimensions().fontScale, type.maxScale);
  useAnnounce(wrong ? hint : null);
  return (
    <View style={{ alignItems: 'center', gap: space.s3 }}>
      <Text variant="bodySm" tone="textSecondary">
        Amount
      </Text>
      <TextInput
        accessibilityLabel="Amount in naira"
        accessibilityHint={hint}
        value={value === '' ? '' : `₦${value}`}
        onChangeText={(t) => {
          onChange(tidyAmount(t));
        }}
        placeholder="₦0"
        placeholderTextColor={color.textMuted}
        keyboardType="decimal-pad"
        autoComplete="off"
        importantForAutofill="no"
        selectTextOnFocus
        maxFontSizeMultiplier={type.maxScale}
        style={{
          minWidth: 160,
          minHeight: type.lineHeight * scale + space.s3,
          paddingHorizontal: space.s3,
          paddingVertical: 0,
          textAlign: 'center',
          color: color.textPrimary,
          fontFamily: fontFamily(type.font, type.weight),
          fontSize: type.size,
          letterSpacing: type.letterSpacing,
          fontVariant: ['tabular-nums'],
          borderBottomWidth: borderWidth.thick,
          borderBottomColor: wrong ? color.status.danger.solid : color.actionFill,
        }}
      />
      <Text
        variant="bodySm"
        align="center"
        tone={wrong ? 'dangerFg' : 'textSecondary'}
        accessibilityLiveRegion="polite"
      >
        {hint}
      </Text>
    </View>
  );
}
