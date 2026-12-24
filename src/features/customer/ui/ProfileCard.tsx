import { Pencil } from 'lucide-react-native';
import { Pressable, View } from 'react-native';

import type { Avatar } from '@/features/customer/domain/avatars';
import { CustomerAvatar } from '@/features/customer/ui/CustomerAvatar';
import { initials } from '@/features/customer/ui/initials';
import { borderWidth, cardSize, color, elevation, radius, space } from '@/shared/theme';
import { Icon, Text } from '@/shared/ui';

const AVATAR = cardSize.avatarLg;
const BADGE = 32;

type Props = {
  name: string;
  email: string;
  avatar: Avatar | null;
  onChangePicture: () => void;
};

/** The Account tab's profile card: the picture (tap to change), the name and the email. */
export function ProfileCard({ name, email, avatar, onChangePicture }: Props) {
  // Airbnb's profile card (Mobbin, 2026-11-15): a raised card, the picture large in a neutral
  // circle, the name and email centred under it.
  return (
    <View
      style={{
        alignItems: 'center',
        gap: space.s3,
        paddingVertical: space.s7,
        paddingHorizontal: space.s5,
        borderRadius: radius.r4,
        borderCurve: 'continuous',
        backgroundColor: color.surface,
        ...elevation.e3,
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Change your picture"
        onPress={onChangePicture}
        testID="account-avatar"
      >
        <CustomerAvatar avatar={avatar} initials={initials(name, email)} size={AVATAR} />
        {/* The badge says the circle can be changed; the circle itself is the button. */}
        <View
          style={{
            position: 'absolute',
            right: 0,
            bottom: 0,
            width: BADGE,
            height: BADGE,
            borderRadius: radius.rFull,
            backgroundColor: color.inverse,
            borderWidth: borderWidth.thick,
            borderColor: color.surface,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Icon as={Pencil} size="xs" tone="onInverse" />
        </View>
      </Pressable>
      <View style={{ alignItems: 'center', gap: space.s2 }}>
        <Text variant="bodyStrong" align="center" numberOfLines={2}>
          {name === '' ? 'Your account' : name}
        </Text>
        <Text variant="bodySm" tone="textSecondary" align="center" numberOfLines={1}>
          {email}
        </Text>
      </View>
    </View>
  );
}
