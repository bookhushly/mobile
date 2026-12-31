import { ArrowUpRight, Headset, Landmark, Plus, type LucideIcon } from 'lucide-react-native';
import { View } from 'react-native';

import { primaryAction, type WalletAction } from '@/features/customer/domain/balance/walletState';
import { color, radius, space } from '@/shared/theme';
import { Icon, PressableScale, Text } from '@/shared/ui';

const FACE = 56;
const OFF = 0.45;
const BUTTONS: Record<WalletAction['key'], { label: string; icon: LucideIcon }> = {
  add: { label: 'Add money', icon: Plus },
  withdraw: { label: 'Withdraw', icon: ArrowUpRight },
  bank: { label: 'My bank', icon: Landmark },
  help: { label: 'Get help', icon: Headset },
};

type Props = {
  actions: readonly WalletAction[];
  onPress: (key: WalletAction['key']) => void;
};

/** The round buttons under the balance. One that can't be used says why to a screen reader. */
export function WalletActions({ actions, onPress }: Props) {
  const main = primaryAction(actions);
  return (
    <View style={{ flexDirection: 'row' }}>
      {actions.map(({ key, enabled, why }) => {
        const { label, icon } = BUTTONS[key];
        return (
          <PressableScale
            key={key}
            testID={`wallet-${key}`}
            accessibilityRole="button"
            accessibilityLabel={why === null ? label : `${label}. ${why}`}
            accessibilityState={{ disabled: !enabled }}
            disabled={!enabled}
            onPress={() => {
              onPress(key);
            }}
            style={{ flex: 1 }}
          >
            <View style={{ alignItems: 'center', gap: space.s3, opacity: enabled ? 1 : OFF }}>
              <View
                style={{
                  width: FACE,
                  height: FACE,
                  borderRadius: radius.rFull,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: key === main ? color.actionFill : color.surface,
                }}
              >
                <Icon as={icon} size="md" tone={key === main ? 'onAction' : 'textPrimary'} />
              </View>
              <Text
                variant="label"
                tone="onInverse"
                align="center"
                numberOfLines={2}
                maxScale={1.15}
              >
                {label}
              </Text>
            </View>
          </PressableScale>
        );
      })}
    </View>
  );
}
