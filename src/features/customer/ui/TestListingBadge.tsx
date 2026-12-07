import { View, type StyleProp, type ViewStyle } from 'react-native';

import { borderWidth, color, radius, space } from '@/shared/theme';
import { Text } from '@/shared/ui';

const BADGE_MAX_SCALE = 1.2;

type Props = { style?: StyleProp<ViewStyle>; testID?: string };

/**
 * "Test listing", as the web shows it (web #245, `test-listing-badge.jsx`): an ink outline pill on
 * white, never violet. Production test listings book like any other and pay in Paystack test mode.
 */
export function TestListingBadge({ style, testID }: Props) {
  return (
    <View
      testID={testID}
      style={[
        {
          alignSelf: 'flex-start',
          paddingHorizontal: space.s3,
          paddingVertical: space.s1,
          borderRadius: radius.rFull,
          borderWidth: borderWidth.hairline,
          borderColor: color.textPrimary,
          backgroundColor: color.surface,
        },
        style,
      ]}
    >
      <Text variant="caption" maxScale={BADGE_MAX_SCALE}>
        Test listing
      </Text>
    </View>
  );
}
