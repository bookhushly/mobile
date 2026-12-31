import { CreditCard, Wallet } from 'lucide-react-native';
import { View } from 'react-native';

import type { WalletWay } from '@/features/customer/hooks/useWalletWay';
import { ChoiceCard } from '@/features/customer/ui/ChoiceCard';
import { space } from '@/shared/theme';
import { Text } from '@/shared/ui';

/** Paystack's page, or their wallet. Without a wallet to offer there is nothing to choose. */
export function PayMethod({ way, disabled }: { way: WalletWay; disabled: boolean }) {
  const { choice, picked, pick } = way;
  if (choice === null) return null;
  return (
    <View style={{ gap: space.s3 }} testID="pay-method">
      <Text variant="bodyStrong" accessibilityRole="header">
        Pay with
      </Text>
      <View accessibilityRole="radiogroup" style={{ gap: space.s5 }}>
        <ChoiceCard
          icon={CreditCard}
          name="Card, transfer, USSD and more"
          line="Choose on Paystack’s secure page"
          chosen={picked === 'card'}
          disabled={disabled}
          onPress={() => {
            pick('card');
          }}
        />
        <ChoiceCard
          icon={Wallet}
          name={choice.label}
          line={choice.line}
          chosen={picked === 'wallet'}
          disabled={disabled}
          off={choice.state === 'off'}
          onPress={() => {
            pick('wallet');
          }}
        />
      </View>
    </View>
  );
}
