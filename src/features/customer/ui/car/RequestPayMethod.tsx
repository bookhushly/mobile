import { View } from 'react-native';

import type { CarPayState } from '@/features/customer/hooks/useCarPayment';
import type { WalletWay } from '@/features/customer/hooks/useWalletWay';
import { PayMethod } from '@/features/customer/ui/checkout/PayMethod';
import { space } from '@/shared/theme';
import { Text } from '@/shared/ui';

/** How to pay for a chosen quote. Gone once a payment is being checked or is over. */
export function RequestPayMethod({ way, state }: { way: WalletWay; state: CarPayState }) {
  const { step } = way;
  const starting = state.kind === 'starting' || state.kind === 'inBrowser';
  const open = state.kind === 'idle' || state.kind === 'failed' || state.kind === 'error';
  if (way.choice === null || !(open || starting)) return null;
  const hello = way.updating ? null : (step?.hello ?? null);
  return (
    <View style={{ gap: space.s7 }}>
      {hello === null ? null : (
        <View accessible accessibilityLiveRegion="polite" testID="car-pay-hello">
          <Text variant="bodyStrong">{hello.title}</Text>
          <Text variant="bodySm" tone="textSecondary">
            {hello.line}
          </Text>
        </View>
      )}
      <PayMethod way={way} disabled={starting} />
    </View>
  );
}
