import { Minus, Plus } from 'lucide-react-native';
import { useState } from 'react';
import { TextInput, View } from 'react-native';

import { quickCounts, typedCount } from '@/features/customer/domain/checkout/ticketPicks';
import { ChoiceChips } from '@/features/customer/ui/car/ChoiceChips';
import { ticketsWord } from '@/features/customer/ui/checkout/selectWords';
import { borderWidth, color, space, typeVariants } from '@/shared/theme';
import { fontFamily } from '@/shared/theme/fonts';
import { announce, Button, formatNaira, IconButton, Sheet, Text } from '@/shared/ui';

const BIG = typeVariants.displayLg;

type Props = {
  visible: boolean;
  /** The ticket type's name. */
  name: string;
  price: number;
  value: number;
  max: number;
  firstName: string | null;
  onClose: () => void;
  onDone: (n: number) => void;
};

/** "How many" (owner, 2026-12-26): tap or type a number instead of tapping + twenty times. */
export function HowManySheet({
  visible,
  name,
  price,
  value,
  max,
  firstName,
  onClose,
  onDone,
}: Props) {
  const [n, setN] = useState(value);
  const quick = quickCounts(max);
  return (
    <Sheet
      visible={visible}
      title={name}
      onClose={onClose}
      scroll
      testID="how-many"
      footer={
        <Button
          label={
            n > 0
              ? `Choose ${ticketsWord(n)}`
              : value > 0
                ? 'Remove these tickets'
                : 'Choose how many'
          }
          disabled={n === 0 && value === 0}
          onPress={() => {
            onDone(n);
          }}
          testID="how-many-done"
        />
      }
    >
      <View style={{ gap: space.s2 }}>
        <Text variant="title" accessibilityRole="header">
          {firstName === null ? 'How many are coming?' : `How many are coming, ${firstName}?`}
        </Text>
        <Text variant="bodySm" tone="textSecondary">
          {`${price > 0 ? `${formatNaira(price)} each. ` : ''}Tap the number to type your own.`}
        </Text>
      </View>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: space.s5,
          paddingVertical: space.s3,
        }}
      >
        <IconButton
          icon={Minus}
          size="lg"
          accessibilityLabel="One fewer"
          disabled={n <= 0}
          onPress={() => {
            setN(n - 1);
          }}
        />
        <TextInput
          accessibilityLabel={`Number of ${name} tickets`}
          accessibilityHint={`Up to ${String(max)}`}
          keyboardType="number-pad"
          selectTextOnFocus
          maxLength={3}
          value={n === 0 ? '' : String(n)}
          placeholder="0"
          placeholderTextColor={color.textMuted}
          onChangeText={(t) => {
            const typed = typedCount(t, max);
            setN(typed);
            if (Number(t.replace(/\D/g, '')) > max) announce(`You can get up to ${String(max)}`);
          }}
          maxFontSizeMultiplier={BIG.maxScale}
          testID="how-many-input"
          style={{
            flex: 1,
            minHeight: BIG.lineHeight + space.s7,
            textAlign: 'center',
            color: color.textPrimary,
            fontFamily: fontFamily(BIG.font, BIG.weight),
            fontSize: BIG.size,
            letterSpacing: BIG.letterSpacing,
          }}
        />
        <IconButton
          icon={Plus}
          size="lg"
          accessibilityLabel="One more"
          disabled={n >= max}
          onPress={() => {
            setN(n + 1);
          }}
        />
      </View>
      {quick.length === 0 ? null : (
        <ChoiceChips
          label="How many"
          value={String(n)}
          clearable={false}
          options={quick.map((q) => ({ value: String(q), label: String(q) }))}
          onChange={(v) => {
            if (v !== null) setN(Number(v));
          }}
        />
      )}
      <Text
        variant="bodySm"
        tone="textSecondary"
        accessibilityLiveRegion="polite"
        testID="how-many-max"
      >
        {n >= max
          ? `That’s the most you can get for this booking`
          : `You can get up to ${String(max)}`}
      </Text>
      <View
        style={{
          flexDirection: 'row',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: space.s3,
          paddingTop: space.s7,
          borderTopWidth: borderWidth.hairline,
          borderTopColor: color.border,
        }}
      >
        <Text variant="body" tone="textSecondary">
          Total
        </Text>
        <Text variant="titleLg" tabular testID="how-many-total">
          {price > 0 ? formatNaira(n * price) : 'Free'}
        </Text>
      </View>
    </Sheet>
  );
}
