import { CircleAlert } from 'lucide-react-native';
import { useWindowDimensions, View } from 'react-native';

import { space, typeVariants } from '@/shared/theme';

import { Icon } from './Icon';
import { Text } from './Text';

const line = typeVariants.bodySm;

type Props = { message: string; testID?: string };

// A field's error line: colour + icon + text (outcome rule), the same glyph Banner uses for danger.
// The icon sits in a box one text line tall so it centres on the first line when the message
// wraps, and grows with Dynamic Type as the line does. Screen readers skip it: the words say it.
export function FieldError({ message, testID = 'field-error' }: Props) {
  const lineH = line.lineHeight * Math.min(useWindowDimensions().fontScale, line.maxScale);
  return (
    <View testID={testID} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.s2 }}>
      <View
        testID="field-error-icon"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={{ height: lineH, justifyContent: 'center' }}
      >
        <Icon as={CircleAlert} size="sm" tone="dangerFg" />
      </View>
      <View style={{ flex: 1 }}>
        <Text variant="bodySm" tone="dangerFg" accessibilityLiveRegion="polite">
          {message}
        </Text>
      </View>
    </View>
  );
}
