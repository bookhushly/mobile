import { Pencil } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import type { Avatar } from '@/features/customer/domain/avatars';
import { CustomerAvatar } from '@/features/customer/ui/CustomerAvatar';
import { initials } from '@/features/customer/ui/initials';
import { PillButton } from '@/features/customer/ui/PillButton';
import { borderWidth, cardSize, color, elevation, radius, space } from '@/shared/theme';
import { Icon, Text } from '@/shared/ui';

const AVATAR = cardSize.avatarLg;
const BADGE = 32;
const RING = 4;
/** How far the picture rises into the cover's foot. */
export const PICTURE_RISE = 56;

type Props = {
  name: string;
  email: string;
  /** Already formatted; null when they gave none. */
  phone: string | null;
  /** Their state, when they gave one. */
  place: string | null;
  /** The details have been read: only then can a missing one be asked for. */
  known: boolean;
  avatar: Avatar | null;
  onChangePicture: () => void;
  /** Opens Edit profile: every detail in one form (owner, 2026-12-24). */
  onEditProfile: () => void;
};

/** Phone and state on one line when they fit, else one under the other (never a stray dot). */
function Contact({ phone, place }: { phone: string; place: string }) {
  const [stacked, setStacked] = useState(false);
  return (
    <Text
      variant="bodySm"
      tone="textSecondary"
      onLines={(n) => {
        if (n > 1) setStacked(true);
      }}
    >
      {stacked ? `${phone}\n${place}` : `${phone} · ${place}`}
    </Text>
  );
}

// Owner, 2026-12-26 (A1): the picture rises into the cover's foot in a white ring, with the name, the
// phone and state, and a small Edit on its line. Centred and stacked, they took half the screen.
export function ProfileCard({
  name,
  email,
  phone,
  place,
  known,
  avatar,
  onChangePicture,
  onEditProfile,
}: Props) {
  const line = phone ?? place ?? (known ? 'Add your phone number' : null);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.s3 }}>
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
      {/* Starts where the photo ends and grows down, so a long name never sits on the photo. */}
      <View style={{ flex: 1, paddingTop: PICTURE_RISE }}>
        <Text variant="headline" numberOfLines={2}>
          {name === '' ? 'Your account' : name}
        </Text>
        {phone !== null && place !== null ? (
          <Contact key={`${phone}${place}`} phone={phone} place={place} />
        ) : line === null ? null : (
          <Text variant="bodySm" tone="textSecondary">
            {line}
          </Text>
        )}
      </View>
      <View style={{ paddingTop: PICTURE_RISE + space.s2 }}>
        <PillButton
          icon={Pencil}
          label="Edit"
          accessibilityLabel="Edit profile"
          onPress={onEditProfile}
          testID="account-edit-profile"
        />
      </View>
    </View>
  );
}
