import { View } from 'react-native';

import { color, radius, space } from '@/shared/theme';

import { PressableScale } from './PressableScale';
import { Text } from './Text';

const HEIGHT = 40;
const BADGE = 24;
/** The pill is 40 tall; the slop makes the target 48 (DESIGN_SYSTEM: targets ≥ 48). */
const SLOP = (48 - HEIGHT) / 2;

type Props = {
  /** The section it opens, for the screen reader: "See all 3, Your bookings". */
  section: string;
  /** How many there are; left out when the full count isn't known (Explore's rails). */
  count?: number;
  onPress: () => void;
  testID?: string;
};

// "See all" beside a section title, everywhere (owner, 2026-12-25, S3): a filled grey pill like
// Edit profile, with the count in a white badge. Ink, not violet: violet stays on the primary
// action and on links inside text.
export function SeeAll({ section, count, onPress, testID }: Props) {
  const n = count === undefined ? '' : ` ${String(count)}`;
  return (
    <PressableScale
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={`See all${n}, ${section}`}
      onPress={onPress}
      hitSlop={SLOP}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.s3,
        minHeight: HEIGHT,
        paddingLeft: space.s5,
        paddingRight: count === undefined ? space.s5 : space.s3,
        borderRadius: radius.rFull,
        backgroundColor: pressed ? color.border : color.wash,
      })}
    >
      <Text variant="label" maxScale={1.2}>
        See all
      </Text>
      {count === undefined ? null : (
        <View
          style={{
            minWidth: BADGE,
            minHeight: BADGE,
            paddingHorizontal: space.s2,
            borderRadius: radius.rFull,
            backgroundColor: color.surface,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Text variant="labelSm" maxScale={1.2}>
            {String(count)}
          </Text>
        </View>
      )}
    </PressableScale>
  );
}
