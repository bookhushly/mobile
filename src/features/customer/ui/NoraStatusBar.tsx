import { View } from 'react-native';

import type { ChatPhase } from '@/features/customer/domain/nora';
import {
  CLOSED_LINE,
  HUMAN_LINE,
  LIVE_PAUSED,
  SUPPORT_UNREACHABLE,
  TALK_TO_PERSON,
  WAITING_LINE,
} from '@/features/customer/ui/noraWords';
import { space } from '@/shared/theme';
import { Banner, Button, Text } from '@/shared/ui';

type Props = {
  phase: ChatPhase;
  busy: boolean;
  handoffFailed: boolean;
  livePaused: boolean;
  onHandOff: () => void;
};

const LINE: Record<Exclude<ChatPhase, 'bot'>, string> = {
  waiting: WAITING_LINE,
  human: HUMAN_LINE,
  closed: CLOSED_LINE,
};

// Under the header: "Talk to a person" (secondary; Send is the primary) while Nora answers, or the
// line saying who answers now. "Live updates paused" stays quiet and never blocks.
export function NoraStatusBar({ phase, busy, handoffFailed, livePaused, onHandOff }: Props) {
  return (
    <View style={{ gap: space.s3 }}>
      {phase === 'bot' ? (
        <Button
          variant="secondary"
          label={TALK_TO_PERSON}
          onPress={onHandOff}
          disabled={busy}
          testID="nora-talk-to-person"
        />
      ) : (
        <Text variant="bodySm" tone="textSecondary" testID="nora-status-line">
          {LINE[phase]}
        </Text>
      )}
      {handoffFailed ? <Banner tone="danger" message={SUPPORT_UNREACHABLE} /> : null}
      {livePaused ? (
        <Text variant="caption" tone="textMuted" testID="nora-live-paused">
          {LIVE_PAUSED}
        </Text>
      ) : null}
    </View>
  );
}
