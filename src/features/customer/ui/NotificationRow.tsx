import {
  Bell,
  CalendarCheck,
  CalendarPlus,
  CalendarX,
  CreditCard,
  Ellipsis,
  Ticket,
  type LucideIcon,
} from 'lucide-react-native';
import { Pressable, View } from 'react-native';

import type { NotificationRow as Row } from '@/features/customer/schemas/notifications';
import { borderWidth, color, radius, space, typeVariants } from '@/shared/theme';
import { Icon, IconButton, Text, useDensity } from '@/shared/ui';

const DOT = space.s3;

// Decorative: the title carries the meaning. Types are free text on web (booking_confirmed,
// payment_received, booking_cancelled, …), so match on the words.
export function typeIcon(type: string): LucideIcon {
  const t = type.toLowerCase();
  if (t === 'event_tickets_available') return Ticket;
  if (t === 'new_event_from_organizer') return CalendarPlus;
  if (t.includes('cancel')) return CalendarX;
  if (/payment|payout|refund|deposit|withdraw|wallet|reversal/.test(t)) return CreditCard;
  if (t.includes('booking')) return CalendarCheck;
  return Bell;
}

type Props = {
  item: Row;
  /** Already worded ("5 min ago"). */
  when: string;
  onPress: (n: Row) => void;
  /** The row's menu: from the visible More button, a long press or the screen-reader action. */
  onLongPress: (n: Row) => void;
};

// Mobbin §5: type icon in a circle · title (bold when unread) · two-line message · time · dot,
// and a visible More button (a long press alone is undiscoverable). Siblings, not nested
// pressables: each is its own target for touch and screen readers.
export function NotificationRow({ item: n, when, onPress, onLongPress }: Props) {
  const d = useDensity();
  const unread = !n.read;
  const spoken = [unread ? 'Unread' : null, n.title, n.message, when]
    .filter((s): s is string => s !== null && s !== '')
    .join(', ');
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'flex-start',
        borderBottomWidth: borderWidth.hairline,
        borderBottomColor: color.border,
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={spoken}
        accessibilityHint="Opens it."
        accessibilityActions={[{ name: 'longpress', label: 'More options' }]}
        onAccessibilityAction={(e) => {
          if (e.nativeEvent.actionName === 'longpress') onLongPress(n);
        }}
        onPress={() => {
          onPress(n);
        }}
        onLongPress={() => {
          onLongPress(n);
        }}
        style={({ pressed }) => ({
          flex: 1,
          minHeight: d.rowMin,
          flexDirection: 'row',
          alignItems: 'flex-start',
          gap: space.s5,
          paddingVertical: space.s5,
          backgroundColor: pressed ? color.wash : 'transparent',
        })}
      >
        {/* Icon rules (DESIGN_SYSTEM §6): bare and ink, level with the title; unread is the
            title's weight and the violet dot, not a tinted disc. */}
        <View style={{ height: typeVariants.bodyStrong.lineHeight, justifyContent: 'center' }}>
          <Icon as={typeIcon(n.type)} size="md" />
        </View>
        {/* Read rows keep full-contrast text on purpose: Mobbin §5 mutes them, but the contrast
          rules forbid muted text, so read vs unread is the title weight, the icon tint and the dot. */}
        <View style={{ flex: 1, gap: space.s2 }}>
          <Text variant={unread ? 'bodyStrong' : 'body'} numberOfLines={2}>
            {n.title}
          </Text>
          <Text variant="bodySm" tone="textSecondary" numberOfLines={2}>
            {n.message}
          </Text>
          <Text variant="caption" tone="textSecondary">
            {when}
          </Text>
        </View>
        {unread ? (
          <View
            testID={`unread-${n.id}`}
            accessibilityLabel="Unread"
            style={{
              width: DOT,
              height: DOT,
              marginTop: space.s2,
              borderRadius: radius.rFull,
              backgroundColor: color.actionFill,
            }}
          />
        ) : null}
      </Pressable>
      <View style={{ paddingTop: space.s3 }}>
        <IconButton
          icon={Ellipsis}
          accessibilityLabel={`More actions for ${n.title}`}
          onPress={() => {
            onLongPress(n);
          }}
        />
      </View>
    </View>
  );
}
