import { Wallet } from 'lucide-react-native';
import { FlatList, RefreshControl, View } from 'react-native';

import type { Earnings } from '@/features/vendor/domain/earnings';
import { ActivityRow } from '@/features/vendor/ui/ActivityRow';
import { EarningsSummary } from '@/features/vendor/ui/EarningsSummary';
import { space } from '@/shared/theme';
import { EmptyState, ErrorState, refreshColors, Screen, SkeletonRows, Text } from '@/shared/ui';

type Props = {
  labels: { thisMonth: string; lastMonth: string };
  state:
    | { status: 'loading' }
    | { status: 'error'; retry: () => void }
    | { status: 'ready'; earnings: Earnings; refreshing: boolean; refresh: () => void };
  onOpenWeb: () => void;
};

/**
 * Earnings (design v13): the month against last month, the balance and where Bookhushly pays it,
 * every payment. No withdraw: Bookhushly pays the wallet out (web #274).
 */
export function EarningsScreen({ labels, state, onOpenWeb }: Props) {
  if (state.status !== 'ready')
    return (
      <Screen scroll>
        <View style={{ gap: space.s5, paddingTop: space.s5 }}>
          <Text variant="titleLg" accessibilityRole="header">
            Earnings
          </Text>
          {state.status === 'loading' ? (
            <SkeletonRows count={5} />
          ) : (
            <ErrorState
              title="We couldn’t load your earnings"
              message="Your money is safe. Check your connection and try again."
              onRetry={state.retry}
            />
          )}
        </View>
      </Screen>
    );

  const e = state.earnings;
  // True in both payout modes (automatic, or Bookhushly's admins); no promise of when.
  const footer =
    e.rail !== 'wallet' ? undefined : (
      <Text variant="bodySm" tone="textSecondary">
        Bookhushly sends your earnings to your bank account.
      </Text>
    );

  // Activity holds up to 100 payments: a list that draws only what's on screen.
  return (
    <Screen footer={footer}>
      <FlatList
        data={e.activity}
        style={{ flex: 1 }}
        keyExtractor={(a) => a.id}
        initialNumToRender={8}
        windowSize={7}
        ListHeaderComponent={
          <EarningsSummary
            earnings={e}
            labels={labels}
            onOpenWeb={onOpenWeb}
            onRetry={state.refresh}
          />
        }
        renderItem={({ item }) => <ActivityRow activity={item} />}
        ListEmptyComponent={
          <EmptyState
            icon={Wallet}
            title="No payments yet"
            message="Money from finished jobs shows here."
          />
        }
        refreshControl={
          <RefreshControl
            refreshing={state.refreshing}
            onRefresh={state.refresh}
            {...refreshColors}
          />
        }
      />
    </Screen>
  );
}
