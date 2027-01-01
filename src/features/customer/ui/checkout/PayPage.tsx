import { ArrowLeft } from 'lucide-react-native';
import { useContext, useEffect, useRef, type ReactNode } from 'react';
import { useWindowDimensions, View, type ScrollView } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import { PayStay, type PayStayFacts } from '@/features/customer/ui/checkout/PayStay';
import { PayTicket, type PayTicketFacts } from '@/features/customer/ui/checkout/PayTicket';
import { EVENT_SHEET_OVERLAP } from '@/features/customer/ui/EventHero';
import { EventStage } from '@/features/customer/ui/EventStage';
import { color, layout, radius, space } from '@/shared/theme';
import { Header, IconButton, Screen, Text, useDensity, useMotionTier, useWide } from '@/shared/ui';

/** What they are paying for. Null while there is nothing to say about it yet. */
export type PayAbout =
  { event: true; ticket: PayTicketFacts | null } | { event: false; stay: PayStayFacts | null };

type Props = {
  about: PayAbout;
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
 * Review and pay, at every step (owner, 2026-12-26: the states rule). What they are paying for
 * stays where it is; the words under it and the footer change. An event is its ticket on the
 * event's photo (Review and pay A); a hotel or an apartment is a card on a plain page (owner,
 * 2026-12-31).
 */
export function PayPage({ about, onBack, footer, children, testID }: Props) {
  const d = useDensity();
  const insets = useContext(SafeAreaInsetsContext) ?? { top: 0 };
  const gutter = useWide() ? layout.tabletGutter : layout.phoneGutter;
  const { height, fontScale } = useWindowDimensions();
  const smooth = useMotionTier() === 'full';
  const scroller = useRef<ScrollView>(null);
  const sheetTop = useRef(0);
  const shown = useRef(testID);
  const { event } = about;
  // On a short phone, or with large text, the ticket fills the screen: a new state's words would
  // arrive under it, unseen. The page moves only as far as those words need.
  useEffect(() => {
    if (shown.current === testID) return;
    shown.current = testID;
    const above = event ? 0 : insets.top + d.rowMin;
    const y = sheetTop.current + WORDS * fontScale - (height - above - FOOTER);
    if (y > 0) scroller.current?.scrollTo({ y, animated: smooth });
  }, [testID, height, fontScale, smooth, event, insets.top, d.rowMin]);
  if (!about.event) {
    return (
      <Screen
        scroll
        scrollRef={scroller}
        header={
          <Header
            title="Review and pay"
            left={
              onBack === null ? (
                // Keeps the title where it is while nothing may leave.
                <View style={{ width: d.minTarget }} />
              ) : (
                <IconButton icon={ArrowLeft} accessibilityLabel="Back" onPress={onBack} />
              )
            }
          />
        }
        {...(footer === null ? {} : { footer })}
      >
        {about.stay === null ? null : <PayStay {...about.stay} />}
        <View
          testID={testID}
          onLayout={(e) => {
            sheetTop.current = e.nativeEvent.layout.y;
          }}
          style={{ paddingTop: about.stay === null ? 0 : space.s3, gap: space.s5 }}
        >
          {children}
        </View>
      </Screen>
    );
  }
  const { ticket } = about;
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
