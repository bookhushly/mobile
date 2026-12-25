import { X, type LucideIcon } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { MiniCards, type MiniCardsKind } from '@/features/customer/ui/MiniCards';
import { PillButton } from '@/features/customer/ui/PillButton';
import { borderWidth, color, space } from '@/shared/theme';
import { Icon, Text, useAnnounce } from '@/shared/ui';

const TARGET = 48;

type Props = {
  title: string;
  message?: string;
  /** Small photo cards where a booking's photo sits, for a row about bookings themselves. */
  art?: MiniCardsKind;
  /** A bare icon instead, for a plain note. */
  icon?: LucideIcon;
  /** Something that worked: the icon in green. */
  success?: boolean;
  action?: { label: string; onPress: () => void; disabled?: boolean };
  onDismiss?: () => void;
  /** The row reports a result: read out when it appears. Leave it off for a standing offer. */
  announce?: boolean;
  testID?: string;
};

// Owner, 2026-12-25: Bookings says what's going on in rows shaped like its own bookings, not in
// coloured boxes. Something missing or waiting keeps a booking's place; a plain note has an icon.
export function StateRow({
  title,
  message,
  art,
  icon,
  success = false,
  action,
  onDismiss,
  announce = false,
  testID,
}: Props) {
  useAnnounce(announce ? [title, message].filter(Boolean).join('. ') : null, true);
  const button: ReactNode =
    action === undefined ? null : (
      <PillButton label={action.label} onPress={action.onPress} disabled={action.disabled} />
    );
  return (
    <View
      testID={testID}
      style={{
        flexDirection: 'row',
        alignItems: art === undefined && button === null ? 'flex-start' : 'center',
        gap: space.s5,
        paddingVertical: space.s5,
        borderBottomWidth: borderWidth.hairline,
        borderBottomColor: color.border,
      }}
    >
      {art !== undefined ? <MiniCards kind={art} /> : null}
      {icon !== undefined ? (
        success ? (
          <Icon as={icon} size="md" tone="successFg" />
        ) : (
          <Icon as={icon} size="md" />
        )
      ) : null}
      <View style={{ flex: 1, gap: space.s3 }}>
        <View accessibilityLiveRegion={announce ? 'polite' : 'none'}>
          <Text variant="bodyStrong">{title}</Text>
          {message === undefined ? null : (
            <Text variant="bodySm" tone="textSecondary">
              {message}
            </Text>
          )}
        </View>
        {art === undefined ? null : button}
      </View>
      {art === undefined ? button : null}
      {onDismiss === undefined ? null : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Dismiss"
          onPress={onDismiss}
          style={{
            width: TARGET,
            height: TARGET,
            alignSelf: 'flex-start',
            alignItems: 'center',
            justifyContent: 'center',
            // The cross lines up with the title and the page's edge; its target reaches past both.
            marginTop: space.s2 - space.s5,
            marginRight: space.s2 - space.s5,
          }}
        >
          <Icon as={X} size="sm" tone="textSecondary" />
        </Pressable>
      )}
    </View>
  );
}
