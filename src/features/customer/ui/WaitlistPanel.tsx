import { CircleCheck } from 'lucide-react-native';
import { View } from 'react-native';

import {
  JOIN_WAITLIST,
  LEAVE_WAITLIST,
  ON_WAITLIST,
  SOLD_OUT,
  WAITLIST_LINE,
} from '@/features/customer/ui/waitlistWords';
import { space } from '@/shared/theme';
import { Button, Icon, Text, TextLink, useAnnounce } from '@/shared/ui';

type Props = {
  onList: boolean;
  pending: boolean;
  /** A neutral line after a failure; the action stays. */
  note: string | null;
  onJoin: () => void;
  onLeave: () => void;
  testID?: string;
};

// Where booking would be on a sold-out event: "Sold out" stays, and the one action is joining the
// waitlist (primary: there is nothing else to do here). On the list: a tick, the line, and a quiet
// Leave link (rejoining is one tap, so no confirm).
export function WaitlistPanel({
  onList,
  pending,
  note,
  onJoin,
  onLeave,
  testID = 'waitlist',
}: Props) {
  useAnnounce(note);
  return (
    <View testID={testID} style={{ gap: space.s2 }}>
      {/* "Sold out" and what we'll do as one block, so the action sits nearest the edge. */}
      <View style={{ gap: space.s1 }}>
        <Text variant="bodyStrong" testID="waitlist-sold-out">
          {SOLD_OUT}
        </Text>
        {onList ? null : (
          <Text variant="bodySm" tone="textSecondary">
            {WAITLIST_LINE}
          </Text>
        )}
      </View>
      {onList ? (
        <View
          accessible
          accessibilityLabel={`${ON_WAITLIST}. ${WAITLIST_LINE}`}
          style={{ gap: space.s1 }}
          testID="waitlist-on"
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s2 }}>
            <Icon as={CircleCheck} size="sm" />
            <Text variant="body">{ON_WAITLIST}</Text>
          </View>
          <Text variant="bodySm" tone="textSecondary">
            {WAITLIST_LINE}
          </Text>
        </View>
      ) : null}
      {onList ? (
        <View style={{ alignItems: 'flex-start' }}>
          <TextLink
            label={LEAVE_WAITLIST}
            onPress={onLeave}
            disabled={pending}
            inline
            testID="waitlist-leave"
          />
        </View>
      ) : (
        <Button label={JOIN_WAITLIST} onPress={onJoin} loading={pending} testID="waitlist-join" />
      )}
      {note !== null ? (
        <Text
          variant="bodySm"
          tone="textSecondary"
          accessibilityLiveRegion="polite"
          testID="waitlist-note"
        >
          {note}
        </Text>
      ) : null}
    </View>
  );
}
