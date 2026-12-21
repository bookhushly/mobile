import { ChevronRight, MessageCircle } from 'lucide-react-native';

import { CHAT_WITH_NORA, NEED_HELP } from '@/features/customer/ui/noraWords';
import { Icon, ListRow } from '@/shared/ui';

type Props = { onPress: () => void; testID?: string };

// A quiet row at the end of a booking's details: opens the Nora chat. Nothing is pre-filled and
// the booking reference isn't sent (the assistant can't see bookings).
export function NeedHelpRow({ onPress, testID = 'booking-need-help' }: Props) {
  return (
    <ListRow
      title={NEED_HELP}
      subtitle={CHAT_WITH_NORA}
      leading={<Icon as={MessageCircle} size="md" />}
      onPress={onPress}
      trailing={<Icon as={ChevronRight} size="sm" tone="textSecondary" />}
      testID={testID}
    />
  );
}
