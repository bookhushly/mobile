import { View } from 'react-native';

import { CHAT_WITH_NORA } from '@/features/customer/ui/noraWords';
import { borderWidth, color, radius, space } from '@/shared/theme';
import { Button, Text } from '@/shared/ui';

type Props = {
  onChat: () => void;
  /** The page has another main action (Try again): a white card with a grey button, not violet. */
  quiet?: boolean;
};

/** Under the Help centre's questions: the way to a real answer when none of them fits. */
export function NoraCard({ onChat, quiet = false }: Props) {
  return (
    <View
      style={{
        gap: space.s5,
        padding: space.s5,
        borderRadius: radius.r4,
        borderCurve: 'continuous',
        backgroundColor: quiet ? color.surface : color.wash,
        borderWidth: borderWidth.hairline,
        borderColor: quiet ? color.border : color.wash,
      }}
    >
      <View>
        <Text variant="bodyStrong">Still need help?</Text>
        <Text variant="bodySm" tone="textSecondary">
          Nora answers in seconds, or gets you a person
        </Text>
      </View>
      <Button variant={quiet ? 'tonal' : 'primary'} label={CHAT_WITH_NORA} onPress={onChat} />
    </View>
  );
}
