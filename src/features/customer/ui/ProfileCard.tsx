import { Pencil } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';

import type { Avatar } from '@/features/customer/domain/avatars';
import { CustomerAvatar } from '@/features/customer/ui/CustomerAvatar';
import { initials } from '@/features/customer/ui/initials';
import { PillButton } from '@/features/customer/ui/PillButton';
import { borderWidth, cardSize, color, elevation, radius, space } from '@/shared/theme';
import { Icon, Skeleton, Text } from '@/shared/ui';

const AVATAR = cardSize.avatarLg;
const BADGE = 32;
const RING = 4;
/** How far the picture rises into the cover's foot. */
export const PICTURE_RISE = 56;
/** Below this (narrow phones, large text) Edit gives up its icon, so a phone number stays whole. */
const ROOMY = 375;

type Props = {
  name: string;
  email: string;
  /** Already formatted; null when they gave none. */
  phone: string | null;
  /** Their state, when they gave one. */
  place: string | null;
  /** The details have been read: only then can a missing one be asked for. */
  known: boolean;
  /** The first read is on its way: nothing is said yet. */
  loading: boolean;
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
  loading,
  avatar,
  onChangePicture,
  onEditProfile,
}: Props) {
  const { width, fontScale } = useWindowDimensions();
  // A missing phone is asked for whether or not there is a state to show with it.
  const line =
    phone ?? (known ? [place, 'Add your phone number'].filter((s) => s !== null).join('\n') : null);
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
        {loading ? (
          <View testID="account-details-loading" style={{ gap: space.s3, paddingTop: space.s2 }}>
            <Skeleton width="80%" height={space.s5} />
            <Skeleton width="60%" height={space.s5} />
          </View>
        ) : (
          <>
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
          </>
        )}
      </View>
      <View style={{ paddingTop: PICTURE_RISE + space.s2 }}>
        <PillButton
          icon={width / fontScale < ROOMY ? undefined : Pencil}
          label="Edit"
          accessibilityLabel="Edit profile"
          onPress={onEditProfile}
          testID="account-edit-profile"
        />
      </View>
    </View>
  );
}
