import { MapPin } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { View } from 'react-native';

import { eventCalendar, isOnlinePlace, venueParts } from '@/features/customer/domain/eventPage';
import type { EventDetail } from '@/features/customer/schemas/listings';
import { openMaps } from '@/features/customer/ui/links';
import { borderWidth, color, radius, space } from '@/shared/theme';
import { Icon, Text, TextLink } from '@/shared/ui';

/** The date tile and the pin share one column, so the words beside them line up. */
const COLUMN = space.s10;

function CalendarTile({ month, day }: { month: string; day: string }) {
  return (
    <View
      testID="event-calendar"
      style={{
        width: COLUMN,
        height: COLUMN,
        overflow: 'hidden',
        borderWidth: borderWidth.hairline,
        borderColor: color.borderStrong,
        borderRadius: radius.r3,
        borderCurve: 'continuous',
      }}
    >
      <View style={{ backgroundColor: color.event.base }}>
        <Text variant="labelSm" tone="onInverse" align="center" maxScale={1}>
          {month}
        </Text>
      </View>
      <View style={{ flex: 1, justifyContent: 'center' }}>
        <Text variant="headline" align="center" maxScale={1}>
          {day}
        </Text>
      </View>
    </View>
  );
}

type FactProps = {
  leading: ReactNode;
  title: string;
  sub: string | null;
  /** Under the words, so a long address keeps the whole width. Its own stop for a screen reader. */
  link?: ReactNode;
  testID: string;
};

function Fact({ leading, title, sub, link, testID }: FactProps) {
  return (
    <View testID={testID} style={{ flexDirection: 'row', gap: space.s5 }}>
      {/* The words beside it say the same. */}
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {leading}
      </View>
      <View style={{ flex: 1 }}>
        <View
          accessible
          accessibilityLabel={sub === null ? title : `${title}, ${sub}`}
          style={{ minHeight: COLUMN, justifyContent: 'center' }}
        >
          <Text variant="bodyStrong">{title}</Text>
          {sub === null ? null : (
            <Text variant="bodySm" tone="textSecondary">
              {sub}
            </Text>
          )}
        </View>
        {link}
      </View>
    </View>
  );
}

type Props = {
  event: EventDetail;
  title: string;
  /** "In 5 days, Ada"; null once it is over. */
  soon: string | null;
  organiser: ReactNode;
  nowMs: number;
};

/**
 * What an event is, who hosts it, when and where, under its poster (owner, 2026-12-30, event page
 * H, after Luma): how soon it is for this person, the name, the host, a small calendar, the place.
 */
export function EventHeading({ event: e, title, soon, organiser, nowMs }: Props) {
  const when = eventCalendar(e, nowMs);
  const venue = venueParts(e.location);
  return (
    <View style={{ gap: space.s7 }}>
      <View style={{ gap: space.s3 }}>
        <View style={{ gap: space.s2 }}>
          {soon === null ? null : (
            <Text variant="bodyStrong" tone="textSecondary" testID="event-soon">
              {soon}
            </Text>
          )}
          <Text variant="warmDisplay" accessibilityRole="header" testID="listing-title">
            {title}
          </Text>
        </View>
        {organiser}
      </View>
      {when === null && venue === null ? null : (
        <View style={{ gap: space.s5 }}>
          {when === null ? null : (
            <Fact
              testID="event-when-line"
              leading={<CalendarTile month={when.month} day={when.day} />}
              title={when.title}
              sub={when.sub}
            />
          )}
          {venue === null ? null : (
            <Fact
              testID="event-venue"
              leading={
                <View
                  style={{
                    width: COLUMN,
                    height: COLUMN,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Icon as={MapPin} size="md" />
                </View>
              }
              title={venue.name}
              sub={venue.area}
              link={
                isOnlinePlace(e.location) ? undefined : (
                  // The link's own side padding is taken back, so it lines up with the address.
                  <View style={{ alignSelf: 'flex-start', marginLeft: -space.s2 }}>
                    <TextLink
                      label="Directions"
                      accessibilityLabel={`Directions to ${venue.name}, opens Maps`}
                      onPress={() => {
                        openMaps(e.location?.trim() ?? '');
                      }}
                    />
                  </View>
                )
              }
            />
          )}
        </View>
      )}
    </View>
  );
}
