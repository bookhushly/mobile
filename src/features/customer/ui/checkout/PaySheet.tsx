import { Circle, CircleAlert, CircleCheck, Clock, MessageCircle } from 'lucide-react-native';
import { View } from 'react-native';

import type { PayStep, PayWords } from '@/features/customer/domain/checkout/payWords';
import { FactRow } from '@/features/customer/ui/FactRow';
import { CHAT_WITH_NORA } from '@/features/customer/ui/noraWords';
import { borderWidth, color, iconSize, space } from '@/shared/theme';
import { Icon, Spinner, Text, useAnnounce } from '@/shared/ui';

const STEP = {
  done: { icon: CircleCheck, tone: 'successFg', spoken: 'Done' },
  waiting: { icon: Clock, tone: 'warningFg', spoken: 'Now' },
  next: { icon: Circle, tone: 'textMuted', spoken: 'Next' },
} as const;

function Steps({ steps, working }: { steps: readonly PayStep[]; working: boolean }) {
  return (
    <View testID="pay-steps">
      {steps.map((s, i) => {
        const look = STEP[s.at];
        const last = i === steps.length - 1;
        return (
          <View
            key={s.title}
            accessible
            accessibilityLabel={[look.spoken, s.title, s.sub].filter((x) => x !== null).join(', ')}
            style={{ flexDirection: 'row', gap: space.s5 }}
          >
            <View style={{ width: iconSize.md, alignItems: 'center', gap: space.s2 }}>
              {s.at === 'waiting' && working ? (
                <Spinner tone="textSecondary" />
              ) : (
                <Icon as={look.icon} size="md" tone={look.tone} />
              )}
              {last ? null : (
                <View
                  style={{
                    flex: 1,
                    width: borderWidth.thick,
                    marginBottom: space.s2,
                    backgroundColor: s.at === 'done' ? color.status.success.solid : color.border,
                  }}
                />
              )}
            </View>
            <View style={{ flex: 1, paddingBottom: last ? 0 : space.s5 }}>
              <Text
                variant={s.at === 'next' ? 'body' : 'bodyStrong'}
                tone={s.at === 'next' ? 'textSecondary' : 'textPrimary'}
              >
                {s.title}
              </Text>
              {s.sub === null ? null : (
                <Text variant="bodySm" tone="textSecondary">
                  {s.sub}
                </Text>
              )}
            </View>
          </View>
        );
      })}
    </View>
  );
}

type Props = {
  words: PayWords;
  /** Being checked right now: the waiting step turns. */
  working?: boolean;
  onHelp: () => void;
};

/** The states rule on Review and pay: what happened, where the money is, the steps, who can help. */
export function PaySheet({ words, working = false, onHelp }: Props) {
  // iOS has no live regions: a new state is announced as it takes the old one's place.
  useAnnounce(words.line === null ? words.title : `${words.title}. ${words.line}`);
  return (
    <>
      <View style={{ flexDirection: 'row', gap: space.s3 }}>
        {words.icon === null ? null : (
          <Icon
            as={CircleAlert}
            size="md"
            tone={words.icon === 'danger' ? 'dangerFg' : 'warningFg'}
          />
        )}
        <View style={{ flex: 1 }} accessibilityLiveRegion="polite">
          <Text variant="title" accessibilityRole="header" testID="pay-heading">
            {words.title}
          </Text>
          {words.line === null ? null : (
            <Text variant="body" tone="textSecondary" testID="pay-line">
              {words.line}
            </Text>
          )}
        </View>
      </View>
      {words.steps.length === 0 ? null : <Steps steps={words.steps} working={working} />}
      {words.help === null ? null : (
        <FactRow
          icon={MessageCircle}
          title={CHAT_WITH_NORA}
          sub={words.help}
          onPress={onHelp}
          testID="pay-help"
        />
      )}
    </>
  );
}
