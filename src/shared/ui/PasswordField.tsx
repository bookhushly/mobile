import { Eye, EyeOff } from 'lucide-react-native';
import { useState } from 'react';
import { Platform, Pressable } from 'react-native';

import { space } from '@/shared/theme';

import { useDensity } from './DensityProvider';
import { Icon } from './Icon';
import { Input } from './Input';

type Props = Omit<Parameters<typeof Input>[0], 'secureTextEntry' | 'right'>;

// Input with a show/hide toggle; the toggle is the only trailing slot so the field stays one target.
export function PasswordField(props: Props) {
  const [shown, setShown] = useState(false);
  const d = useDensity();
  return (
    <Input
      autoCapitalize="none"
      autoCorrect={false}
      // Latin keyboards only (iOS). With the default type the field took the last keyboard used,
      // Arabic on the owner's phone, so the password went in right to left (recording,
      // 2026-12-07). The email field already gets a Latin one from its email type.
      keyboardType={Platform.OS === 'ios' ? 'ascii-capable' : 'default'}
      {...props}
      secureTextEntry={!shown}
      right={
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={shown ? 'Hide password' : 'Show password'}
          // The slop never reaches left into the text; the box itself is a full target.
          hitSlop={{ left: 0, right: space.s3, top: space.s3, bottom: space.s3 }}
          style={{ minWidth: d.minTarget, minHeight: d.minTarget, alignItems: 'center', justifyContent: 'center' }}
          onPress={() => {
            setShown((s) => !s);
          }}
        >
          <Icon as={shown ? EyeOff : Eye} size="sm" tone="textSecondary" />
        </Pressable>
      }
    />
  );
}
