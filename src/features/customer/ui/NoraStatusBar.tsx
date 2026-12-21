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
import { Banner, Button, Text, useAnnounce } from '@/shared/ui';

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
  // VoiceOver hears who answers now when it changes (Android reads the live region).
  useAnnounce(phase === 'bot' ? null : LINE[phase]);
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
        <Text
          variant="bodySm"
          tone="textSecondary"
          accessibilityLiveRegion="polite"
          testID="nora-status-line"
        >
          {LINE[phase]}
        </Text>
      )}
      {handoffFailed ? (
        // A transient failure: neutral, never a refusal.
        <Banner tone="neutral" message={SUPPORT_UNREACHABLE} testID="nora-handoff-failed" />
      ) : null}
      {livePaused ? (
        <Text variant="caption" tone="textMuted" testID="nora-live-paused">
          {LIVE_PAUSED}
        </Text>
      ) : null}
    </View>
  );
}
