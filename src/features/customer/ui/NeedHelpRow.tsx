import { MessageCircle } from 'lucide-react-native';
import { View } from 'react-native';

import { FactRow } from '@/features/customer/ui/FactRow';
import { CHAT_WITH_NORA, NEED_HELP } from '@/features/customer/ui/noraWords';
import { SectionHeader } from '@/shared/ui';

type Props = { onPress: () => void; testID?: string };

// The last section of a booking: opens the Nora chat. Nothing is pre-filled and the booking
// reference isn't sent (the assistant can't see bookings, so the row never says it can).
export function NeedHelpRow({ onPress, testID = 'booking-need-help' }: Props) {
  return (
    <View>
      <SectionHeader label={NEED_HELP} />
      <FactRow
        icon={MessageCircle}
        title={CHAT_WITH_NORA}
        sub="Quick answers, or a person who can help"
        onPress={onPress}
        testID={testID}
      />
    </View>
  );
}
