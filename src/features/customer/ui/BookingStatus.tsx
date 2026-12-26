import {
  CircleCheck,
  CircleX,
  Clock,
  DoorOpen,
  LogOut,
  Undo2,
  type LucideIcon,
} from 'lucide-react-native';
import { View } from 'react-native';

import type { StatusLine, StatusMark } from '@/features/customer/domain/bookingMoment';
import { color, elevation, radius, space, type StatusTone } from '@/shared/theme';
import { Icon, Text } from '@/shared/ui';

const MARK: Record<StatusMark, { icon: LucideIcon; tone: StatusTone }> = {
  done: { icon: CircleCheck, tone: 'success' },
  waiting: { icon: Clock, tone: 'warning' },
  inside: { icon: DoorOpen, tone: 'success' },
  past: { icon: LogOut, tone: 'neutral' },
  cancelled: { icon: CircleX, tone: 'danger' },
  refunded: { icon: Undo2, tone: 'neutral' },
  closed: { icon: CircleX, tone: 'neutral' },
};

/** A booking's status over its photo: a white pill, the icon carrying the colour, how soon it is. */
export function BookingStatus({ status }: { status: StatusLine }) {
  const m = MARK[status.mark];
  return (
    <View
      testID="booking-status"
      accessible
      accessibilityLabel={status.detail === null ? status.word : `${status.word}, ${status.detail}`}
      style={{
        alignSelf: 'flex-start',
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.s3,
        paddingLeft: space.s3,
        paddingRight: space.s5,
        paddingVertical: space.s3,
        borderRadius: radius.rFull,
        backgroundColor: color.surface,
        ...elevation.e3,
      }}
    >
      <Icon as={m.icon} size="md" color={color.status[m.tone].solid} />
      <Text variant="label" style={{ flexShrink: 1 }}>
        {status.word}
        {status.detail === null ? null : (
          <Text variant="bodySm" tone="textSecondary">{` · ${status.detail}`}</Text>
        )}
      </Text>
    </View>
  );
}
