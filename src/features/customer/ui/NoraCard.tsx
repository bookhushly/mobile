import { View } from 'react-native';

import { CHAT_WITH_NORA } from '@/features/customer/ui/noraWords';
import { color, radius, space } from '@/shared/theme';
import { Button, Text } from '@/shared/ui';

/** Under the Help centre's questions: the way to a real answer when none of them fits. */
export function NoraCard({ onChat }: { onChat: () => void }) {
  return (
    <View
      style={{
        gap: space.s5,
        padding: space.s5,
        borderRadius: radius.r4,
        borderCurve: 'continuous',
        backgroundColor: color.wash,
      }}
    >
      <View>
        <Text variant="bodyStrong">Still need help?</Text>
        <Text variant="bodySm" tone="textSecondary">
          Nora answers in seconds, or gets you a person
        </Text>
      </View>
      <Button label={CHAT_WITH_NORA} onPress={onChat} />
    </View>
  );
}
