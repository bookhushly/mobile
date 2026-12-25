import type { LucideIcon } from 'lucide-react-native';
import { View } from 'react-native';

import { space } from '@/shared/theme';
import { Icon, Stack, Text } from '@/shared/ui';

export type Benefit = { icon: LucideIcon; title: string; line: string };

/** What an account gives, on the signed-out tabs: each reads as one line to a screen reader. */
export function BenefitList({ items }: { items: readonly Benefit[] }) {
  return (
    <Stack gap="s5">
      {items.map((b) => (
        <View
          key={b.title}
          accessible
          accessibilityLabel={`${b.title}. ${b.line}`}
          style={{ flexDirection: 'row', gap: space.s5, alignItems: 'flex-start' }}
        >
          {/* A bare ink icon level with the title's line (DESIGN_SYSTEM §6): no disc. */}
          <View style={{ height: space.s7, justifyContent: 'center' }}>
            <Icon as={b.icon} size="md" />
          </View>
          <View style={{ flex: 1 }}>
            <Text variant="bodyStrong">{b.title}</Text>
            <Text variant="bodySm" tone="textSecondary">
              {b.line}
            </Text>
          </View>
        </View>
      ))}
    </Stack>
  );
}
