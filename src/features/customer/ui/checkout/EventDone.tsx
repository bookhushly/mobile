import { Navigation, Share2, Ticket, X, type LucideIcon } from 'lucide-react-native';
import { useContext, useEffect, useRef, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import type { GoingTicket } from '@/features/customer/domain/checkout/goingWords';
import { Confetti } from '@/features/customer/ui/checkout/Confetti';
import { GoingTickets } from '@/features/customer/ui/checkout/GoingTickets';
import { EventStage } from '@/features/customer/ui/EventStage';
import { maskEmail } from '@/shared/lib/maskEmail';
import { createFeedback } from '@/shared/platform/feedback';
import { layout, space } from '@/shared/theme';
import { Button, Icon, PressableScale, Text, useAnnounce, useDensity, useWide } from '@/shared/ui';
import { FocusStatusBar } from '@/shared/ui/FocusStatusBar';

type Props = {
  firstName: string | null;
  title: string;
  /** "Lagos Jazz Night is in 5 days". */
  line: string;
  image: string | null;
  tickets: readonly GoingTicket[];
  /** The tickets are still being made (G5): said in place of where the email went. */
  note: string | null;
  email: string | null;
  onView: () => void;
  onDone: () => void;
  /** Null when there is no page to share, or no place to go to. */
  onShare: (() => void) | null;
  onDirections: (() => void) | null;
};

function Action({
  icon,
  label,
  onPress,
}: {
  icon: LucideIcon;
  label: string;
  onPress: () => void;
}) {
  const d = useDensity();
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={label} onPress={onPress}>
      <View
        style={{
          minWidth: d.minTarget * 2,
          minHeight: d.minTarget,
          alignItems: 'center',
          justifyContent: 'center',
          gap: space.s3,
          padding: space.s3,
        }}
      >
        <Icon as={icon} size="md" tone="onInverse" />
        <Text variant="label" tone="onInverse" align="center">
          {label}
        </Text>
      </View>
    </PressableScale>
  );
}

/** Paid for an event (owner, 2026-12-26, After paying): the whole page is the event, and theirs. */
export function EventDone({
  firstName,
  title,
  line,
  image,
  tickets,
  note,
  email,
  onView,
  onDone,
  onShare,
  onDirections,
}: Props) {
  const d = useDensity();
  const insets = useContext(SafeAreaInsetsContext) ?? { top: 0, bottom: 0 };
  const gutter = useWide() ? layout.tabletGutter : layout.phoneGutter;
  // Haptic only, never the gate's sounds (not loaded).
  const [feedback] = useState(createFeedback);
  // StrictMode (dev) runs mount effects twice; the ref keeps it to one buzz.
  const buzzed = useRef(false);
  useEffect(() => {
    if (buzzed.current) return;
    buzzed.current = true;
    feedback.cue('success');
  }, [feedback]);
  const heading = firstName === null ? 'You’re going!' : `You’re going, ${firstName}!`;
  // iOS has no live regions: without this VoiceOver never says the payment worked.
  useAnnounce(line === '' ? heading : `${heading} ${line}`, true);
  const foot =
    note ?? (email === null || email === '' ? null : `Confirmation sent to ${maskEmail(email)}`);

  return (
    <EventStage image={image} style={{ flex: 1 }} testID="booked-done">
      <FocusStatusBar style="light" />
      <Confetti />
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{
          flexGrow: 1,
          width: '100%',
          maxWidth: layout.formMaxWidth,
          alignSelf: 'center',
          paddingTop: insets.top + space.s2,
          paddingBottom: space.s5,
          paddingHorizontal: gutter,
          gap: space.s7,
        }}
      >
        <View style={{ alignItems: 'flex-end' }}>
          <PressableScale accessibilityRole="button" accessibilityLabel="Close" onPress={onDone}>
            <View
              style={{
                width: d.minTarget,
                height: d.minTarget,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Icon as={X} size="md" tone="onInverse" />
            </View>
          </PressableScale>
        </View>
        <View style={{ gap: space.s2 }} accessibilityLiveRegion="polite">
          <Text variant="display" tone="onInverse" align="center" accessibilityRole="header">
            {heading}
          </Text>
          {line === '' ? null : (
            <Text variant="headline" tone="onEvent" align="center" testID="going-line">
              {line}
            </Text>
          )}
        </View>
        <View style={{ flexGrow: 1, justifyContent: 'center' }}>
          <GoingTickets tickets={tickets} title={title} image={image} />
        </View>
        {onShare === null && onDirections === null ? null : (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-evenly' }}>
            {onShare === null ? null : (
              <Action icon={Share2} label="Share event" onPress={onShare} />
            )}
            {onDirections === null ? null : (
              <Action icon={Navigation} label="Directions" onPress={onDirections} />
            )}
          </View>
        )}
      </ScrollView>
      {/* Outside the scroll: on a small phone the button would start below the screen. */}
      <View
        testID="booked-footer"
        style={{
          width: '100%',
          maxWidth: layout.formMaxWidth,
          alignSelf: 'center',
          paddingHorizontal: gutter,
          paddingTop: space.s3,
          paddingBottom: Math.max(insets.bottom, space.s5),
          gap: space.s5,
        }}
      >
        <Button label="Show my tickets" icon={Ticket} onPress={onView} />
        {foot === null ? null : (
          <Text
            variant="bodySm"
            tone="onInverse"
            align="center"
            testID={note === null ? 'booked-email' : 'booked-note'}
          >
            {foot}
          </Text>
        )}
      </View>
    </EventStage>
  );
}
