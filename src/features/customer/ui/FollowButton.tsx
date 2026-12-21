import { Check } from 'lucide-react-native';
import { View } from 'react-native';

import {
  FOLLOW,
  FOLLOWING,
  followingLabel,
  followLabel,
} from '@/features/customer/ui/waitlistWords';
import { borderWidth, color, radius, space } from '@/shared/theme';
import { Icon, PressableScale, Text, useDensity } from '@/shared/ui';

type Props = {
  /** The organiser's name, for the spoken label. */
  name: string;
  following: boolean;
  /** Reading the state, or a change in flight. */
  pending: boolean;
  onPress: () => void;
  testID?: string;
};

// A small secondary pill. Following is the selected state: the selected wash, a violet outline and
// tick (never hue alone: the tick and the word change too). Pending is the muted fill, not opacity.
export function FollowButton({ name, following, pending, onPress, testID = 'follow' }: Props) {
  const d = useDensity();
  return (
    <PressableScale
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={following ? followingLabel(name) : followLabel(name)}
      accessibilityState={{ selected: following, disabled: pending, busy: pending }}
      disabled={pending}
      onPress={onPress}
    >
      <View
        style={{
          minHeight: d.minTarget,
          paddingHorizontal: space.s4,
          flexDirection: 'row',
          alignItems: 'center',
          gap: space.s2,
          borderRadius: radius.rFull,
          borderCurve: 'continuous',
          borderWidth: following ? borderWidth.thick : borderWidth.hairline,
          borderColor: pending
            ? color.border
            : following
              ? color.actionPressed
              : color.borderStrong,
          backgroundColor: pending ? color.wash : following ? color.selectedWash : color.surface,
        }}
      >
        {following ? (
          <Icon as={Check} size="sm" color={pending ? color.textMuted : color.actionPressed} />
        ) : null}
        <Text
          variant="label"
          tone={pending ? 'textMuted' : 'textPrimary'}
          numberOfLines={1}
          maxScale={1.3}
        >
          {following ? FOLLOWING : FOLLOW}
        </Text>
      </View>
    </PressableScale>
  );
}
