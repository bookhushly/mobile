import { Pencil } from 'lucide-react-native';
import { Pressable, View } from 'react-native';

import type { Avatar } from '@/features/customer/domain/avatars';
import { CustomerAvatar } from '@/features/customer/ui/CustomerAvatar';
import { initials } from '@/features/customer/ui/initials';
import { borderWidth, cardSize, color, elevation, radius, space } from '@/shared/theme';
import { Button, Icon, Text } from '@/shared/ui';

const AVATAR = cardSize.avatarLg;
const BADGE = 32;
const RING = 4;

type Props = {
  name: string;
  email: string;
  /** Their state, when they gave one. */
  place: string | null;
  avatar: Avatar | null;
  onChangePicture: () => void;
  /** Opens Edit profile: every detail in one form (owner, 2026-12-24). */
  onEditProfile: () => void;
};

/** The Account tab's profile: the picture (tap to change), the name, where and the email, Edit profile. */
export function ProfileCard({ name, email, place, avatar, onChangePicture, onEditProfile }: Props) {
  // Owner, 2026-12-24 (P4): no card; the picture rises into the cover in a white ring, the name and
  // email centred under it, Edit profile a filled grey pill (not an outline).
  return (
    <View style={{ alignItems: 'center', gap: space.s3 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Change your picture"
        onPress={onChangePicture}
        testID="account-avatar"
        style={{
          borderRadius: radius.rFull,
          borderWidth: RING,
          borderColor: color.surface,
          backgroundColor: color.surface,
          ...elevation.e3,
        }}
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
          {place === null ? email : `${place} · ${email}`}
        </Text>
      </View>
      <Button
        variant="tonal"
        icon={Pencil}
        label="Edit profile"
        onPress={onEditProfile}
        testID="account-edit-profile"
      />
    </View>
  );
}
