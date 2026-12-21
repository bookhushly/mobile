import { View } from 'react-native';

import type { ChatMessage } from '@/features/customer/domain/nora';
import { NoraText } from '@/features/customer/ui/NoraText';
import { AGENT_LABEL, NORA_LABEL, NOT_SENT, TRY_AGAIN } from '@/features/customer/ui/noraWords';
import { color, radius, space } from '@/shared/theme';
import { Text, TextLink } from '@/shared/ui';

type Props = {
  message: Pick<ChatMessage, 'role' | 'content' | 'delivery' | 'failNote'>;
  /** Try again on a message that wasn't sent; absent when sending is stopped (the hourly limit). */
  onRetry?: () => void;
  testID?: string;
};

// User bubbles on the right in ink with white text; Nora's and agents' on the left on the grey
// surface, each under a small label saying who wrote it.
export function NoraBubble({ message: m, onRetry, testID }: Props) {
  const mine = m.role === 'user';
  const failed = m.delivery === 'failed';
  return (
    <View testID={testID} style={{ alignItems: mine ? 'flex-end' : 'flex-start', gap: space.s2 }}>
      {mine ? null : (
        <Text variant="caption" tone="textSecondary">
          {m.role === 'agent' ? AGENT_LABEL : NORA_LABEL}
        </Text>
      )}
      <View
        style={{
          maxWidth: '85%',
          paddingHorizontal: space.s5,
          paddingVertical: space.s3,
          borderRadius: radius.r4,
          borderCurve: 'continuous',
          backgroundColor: mine ? color.inverse : color.wash,
          opacity: m.delivery === 'sending' ? 0.7 : 1,
        }}
      >
        <NoraText text={m.content} tone={mine ? 'onInverse' : 'textPrimary'} />
      </View>
      {failed ? (
        <View style={{ alignItems: 'flex-end' }} accessibilityLiveRegion="polite">
          <Text variant="caption" tone="dangerFg">
            {NOT_SENT}
          </Text>
          {m.failNote === null ? null : (
            <Text variant="caption" tone="textSecondary" align="right">
              {m.failNote}
            </Text>
          )}
          {onRetry === undefined ? null : (
            <TextLink label={TRY_AGAIN} size="sm" onPress={onRetry} />
          )}
        </View>
      ) : null}
    </View>
  );
}
