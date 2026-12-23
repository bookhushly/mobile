import { Check } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import {
  AVATAR_PEOPLE,
  AVATAR_TONES,
  DEFAULT_TONE,
  type Avatar,
  type AvatarTone,
} from '@/features/customer/domain/avatars';
import { AVATAR_NAMES, AVATAR_TONE_NAMES } from '@/features/customer/ui/avatarWords';
import { CustomerAvatar } from '@/features/customer/ui/CustomerAvatar';
import { borderWidth, color, density, radius, space } from '@/shared/theme';
import { AVATAR_TONES as TONE_COLORS } from '@/shared/theme/avatarColors';
import { Icon, ListRow, Sheet, Text } from '@/shared/ui';

const SIZE = 64;
const SMALL = 48;
const SWATCH = 32;
const RING = borderWidth.thick;

type Props = {
  visible: boolean;
  avatar: Avatar | null;
  initials: string;
  /** A person or initials: the choice is made, the sheet can close. */
  onPick: (next: Avatar | null) => void;
  /** A new tone for the chosen person: saved, but the sheet stays open to compare. */
  onTone: (next: Avatar) => void;
  onClose: () => void;
};

// Pick a picture: one of eight people, four to a row, a skin tone under them, or your initials.
// The chosen person and tone carry the violet ring (a selected state, the one place violet
// belongs); a tap picks. A tone tapped while on initials waits for the next person picked.
export function AvatarSheet({ visible, avatar, initials, onPick, onTone, onClose }: Props) {
  const [heldTone, setHeldTone] = useState<AvatarTone>(avatar?.tone ?? DEFAULT_TONE);
  const tone = avatar?.tone ?? heldTone;
  const pickTone = (next: AvatarTone) => {
    setHeldTone(next);
    if (avatar !== null) onTone({ person: avatar.person, tone: next });
  };
  return (
    <Sheet visible={visible} title="Choose a picture" onClose={onClose} testID="avatar-sheet">
      <View
        accessibilityRole="radiogroup"
        style={{
          flexDirection: 'row',
          flexWrap: 'wrap',
          rowGap: space.s5,
          paddingBottom: space.s7,
        }}
      >
        {AVATAR_PEOPLE.map((person) => {
          const chosen = person === avatar?.person;
          return (
            <Pressable
              key={person}
              accessibilityRole="radio"
              accessibilityLabel={AVATAR_NAMES[person]}
              accessibilityState={{ checked: chosen }}
              onPress={() => {
                onPick({ person, tone });
              }}
              testID={`avatar-${person}`}
              style={{ width: '25%', alignItems: 'center' }}
            >
              <View
                style={{
                  padding: RING,
                  borderRadius: radius.rFull,
                  borderWidth: RING,
                  borderColor: chosen ? color.actionFill : 'transparent',
                }}
              >
                <CustomerAvatar avatar={{ person, tone }} initials={initials} size={SIZE} />
              </View>
            </Pressable>
          );
        })}
      </View>
      <View style={{ gap: space.s3, paddingBottom: space.s7 }}>
        <Text variant="label">Skin tone</Text>
        <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', gap: space.s3 }}>
          {AVATAR_TONES.map((id) => {
            const chosen = id === tone;
            return (
              <Pressable
                key={id}
                accessibilityRole="radio"
                accessibilityLabel={AVATAR_TONE_NAMES[id]}
                accessibilityState={{ checked: chosen }}
                onPress={() => {
                  pickTone(id);
                }}
                testID={`avatar-tone-${id}`}
                style={{
                  width: density.customer.minTarget,
                  height: density.customer.minTarget,
                  borderRadius: radius.rFull,
                  borderWidth: borderWidth.thick,
                  borderColor: chosen ? color.actionFill : color.border,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <View
                  style={{
                    width: SWATCH,
                    height: SWATCH,
                    borderRadius: radius.rFull,
                    backgroundColor: TONE_COLORS[id].skin,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {chosen ? (
                    <Icon
                      as={Check}
                      size="sm"
                      tone={id === 'deep' || id === 'brown' ? 'onInverse' : 'textPrimary'}
                    />
                  ) : null}
                </View>
              </Pressable>
            );
          })}
        </View>
      </View>
      <ListRow
        title="Use my initials"
        leading={<CustomerAvatar avatar={null} initials={initials} size={SMALL} />}
        checked={avatar === null}
        onPress={() => {
          onPick(null);
        }}
        testID="avatar-initials"
      />
    </Sheet>
  );
}
