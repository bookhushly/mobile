import { Wallet } from 'lucide-react-native';
import { View } from 'react-native';

import { space } from '@/shared/theme';
import { EmptyState, Screen, Text } from '@/shared/ui';

/** Earnings for hotels, apartments and events: only the website has them so far. */
export function EarningsOnWeb({ onOpenWeb }: { onOpenWeb: () => void }) {
  return (
    <Screen scroll>
      <View style={{ gap: space.s5, paddingTop: space.s5 }}>
        <Text variant="titleLg" accessibilityRole="header">
          Earnings
        </Text>
        <EmptyState
          icon={Wallet}
          title="See your earnings on the website"
          message="Your payments and payouts are on bookhushly.com."
          action={{ label: 'Open bookhushly.com', onPress: onOpenWeb }}
        />
      </View>
    </Screen>
  );
}
