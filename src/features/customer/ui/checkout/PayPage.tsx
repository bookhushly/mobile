import { ArrowLeft } from 'lucide-react-native';
import { useContext, useEffect, useRef, type ReactNode } from 'react';
import { useWindowDimensions, View, type ScrollView } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import { PayTicket, type PayTicketFacts } from '@/features/customer/ui/checkout/PayTicket';
import { EVENT_SHEET_OVERLAP } from '@/features/customer/ui/EventHero';
import { EventStage } from '@/features/customer/ui/EventStage';
import { color, layout, radius, space } from '@/shared/theme';
import { IconButton, Screen, Text, useDensity, useMotionTier, useWide } from '@/shared/ui';

type Props = {
  /** Null while there is nothing to say about the booking yet. */
  ticket: PayTicketFacts | null;
  /** Null while a payment is being started or checked: nothing leaves then (P6). */
  onBack: (() => void) | null;
  footer: ReactNode;
  children: ReactNode;
  testID: string;
};

// The ticket is white: it must not reach a white clock.
const STAGE_UNTIL = 64;
// About what a state's heading and line take from the sheet's top, and the footer from the screen.
const WORDS = 168;
const FOOTER = 152;

/**
 * Review and pay, at every step (owner, 2026-12-26: Review and pay A and the states rule). The
 * photo and the ticket stay where they are; the sheet under them and the footer change.
 */
export function PayPage({ ticket, onBack, footer, children, testID }: Props) {
  const d = useDensity();
  const insets = useContext(SafeAreaInsetsContext) ?? { top: 0 };
  const gutter = useWide() ? layout.tabletGutter : layout.phoneGutter;
  const { height, fontScale } = useWindowDimensions();
  const smooth = useMotionTier() === 'full';
  const scroller = useRef<ScrollView>(null);
  const sheetTop = useRef(0);
  const shown = useRef(testID);
  // On a short phone, or with large text, the ticket fills the screen: a new state's words would
  // arrive under it, unseen. The page moves only as far as those words need.
  useEffect(() => {
    if (shown.current === testID) return;
    shown.current = testID;
    const y = sheetTop.current + WORDS * fontScale - (height - FOOTER);
    if (y > 0) scroller.current?.scrollTo({ y, animated: smooth });
  }, [testID, height, fontScale, smooth]);
  return (
    <Screen
      scroll
      scrollRef={scroller}
      overlayHeader
      overlayUntil={STAGE_UNTIL}
      overlayStatus="light"
      header={
        <View style={{ flexDirection: 'row', minHeight: d.minTarget }}>
          {onBack === null ? null : (
            <IconButton icon={ArrowLeft} accessibilityLabel="Back" onPress={onBack} />
          )}
        </View>
      }
      {...(footer === null ? {} : { footer })}
    >
      <EventStage
        image={ticket?.image ?? null}
        style={{
          marginHorizontal: -gutter,
          // The page's own gap between blocks, and the sheet's ride over the photo's foot.
          marginBottom: -space.s5 - EVENT_SHEET_OVERLAP,
          paddingHorizontal: gutter,
          paddingTop: insets.top + space.s2,
          paddingBottom: space.s7 + EVENT_SHEET_OVERLAP,
          gap: space.s7,
        }}
      >
        <View
          style={{
            minHeight: d.minTarget,
            justifyContent: 'center',
            // On the Back button's line, clear of it on both sides.
            paddingHorizontal: d.minTarget + space.s3,
          }}
        >
          <Text variant="headline" tone="onInverse" align="center" accessibilityRole="header">
            Review and pay
          </Text>
        </View>
        {ticket === null ? null : <PayTicket {...ticket} />}
      </EventStage>
      <View
        testID={testID}
        onLayout={(e) => {
          sheetTop.current = e.nativeEvent.layout.y;
        }}
        style={{
          marginHorizontal: -gutter,
          paddingHorizontal: gutter,
          paddingTop: space.s7,
          gap: space.s5,
          borderTopLeftRadius: radius.r4,
          borderTopRightRadius: radius.r4,
          borderCurve: 'continuous',
          backgroundColor: color.surface,
        }}
      >
        {children}
      </View>
    </Screen>
  );
}
