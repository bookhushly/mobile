import { View } from 'react-native';

import type { Guest } from '@/features/customer/domain/checkout/selection';
import { initials } from '@/features/customer/ui/initials';
import { borderWidth, color, space } from '@/shared/theme';
import { Text, TextLink, useDensity } from '@/shared/ui';

type Props = { guest: Guest; onEdit: () => void };

/** Who the tickets go to, already filled in from their account; Edit opens the fields. */
export function GuestSummary({ guest, onEdit }: Props) {
  const d = useDensity();
  const name = guest.name.trim();
  return (
    <View testID="guest-summary">
      <Text variant="title" accessibilityRole="header">
        We’ll send your tickets to
      </Text>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: space.s5,
          paddingVertical: space.s5,
          borderBottomWidth: borderWidth.hairline,
          borderBottomColor: color.border,
        }}
      >
        <View
          accessible={false}
          importantForAccessibility="no-hide-descendants"
          accessibilityElementsHidden
          style={{
            width: d.minTarget,
            height: d.minTarget,
            borderRadius: d.minTarget / 2,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: color.event.base,
          }}
        >
          <Text variant="label" tone="onInverse" maxScale={1}>
            {initials(name, guest.email)}
          </Text>
        </View>
        <View accessible style={{ flex: 1 }}>
          {name === '' ? null : <Text variant="bodyStrong">{name}</Text>}
          <Text variant="bodySm" tone="textSecondary">
            {guest.email.trim()}
          </Text>
          <Text variant="bodySm" tone="textSecondary" tabular>
            {guest.phone.trim()}
          </Text>
        </View>
        <TextLink
          label="Edit"
          accessibilityLabel="Edit your details"
          onPress={onEdit}
          testID="guest-edit"
        />
      </View>
    </View>
  );
}
