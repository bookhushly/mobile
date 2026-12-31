import { View } from 'react-native';

import { HelpRow } from '@/features/customer/ui/HelpRow';
import { NEED_HELP } from '@/features/customer/ui/noraWords';
import { SectionHeader } from '@/shared/ui';

type Props = { onPress: () => void; testID?: string };

// The last section of a booking: opens the Nora chat, or a call while offline. Nothing is pre-filled and the booking
// reference isn't sent (the assistant can't see bookings, so the row never says it can).
export function NeedHelpRow({ onPress, testID = 'booking-need-help' }: Props) {
  return (
    <View>
      <SectionHeader label={NEED_HELP} />
      <HelpRow
        sub="Quick answers, or a person who can help"
        offlineSub="You’re offline, so the chat can’t open"
        onChat={onPress}
        testID={testID}
      />
    </View>
  );
}
