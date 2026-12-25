import { ChevronDown, ChevronUp } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import type { Faq } from '@/features/customer/schemas/content';
import { borderWidth, color, space } from '@/shared/theme';
import { Icon, Text, useDensity } from '@/shared/ui';

/** One question; its answer opens under it. */
export function FaqRow({ faq }: { faq: Faq }) {
  const d = useDensity();
  const [open, setOpen] = useState(false);
  return (
    <View style={{ borderBottomWidth: borderWidth.hairline, borderBottomColor: color.border }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={faq.question}
        accessibilityState={{ expanded: open }}
        onPress={() => {
          setOpen(!open);
        }}
        style={({ pressed }) => ({
          minHeight: d.rowMin,
          flexDirection: 'row',
          alignItems: 'center',
          gap: space.s5,
          paddingVertical: space.s5,
          backgroundColor: pressed ? color.wash : 'transparent',
        })}
      >
        <Text variant="bodyStrong" style={{ flex: 1 }}>
          {faq.question}
        </Text>
        <Icon as={open ? ChevronUp : ChevronDown} size="sm" tone="textSecondary" />
      </Pressable>
      {open ? (
        <Text variant="body" tone="textSecondary" style={{ paddingBottom: space.s5 }}>
          {faq.answer}
        </Text>
      ) : null}
    </View>
  );
}
