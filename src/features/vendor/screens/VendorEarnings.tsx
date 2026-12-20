import { useState } from 'react';

import { monthLabels } from '@/features/vendor/domain/today';
import { useVendorSession } from '@/features/vendor/hooks/VendorContext';
import { useEarnings } from '@/features/vendor/hooks/useEarnings';
import { EarningsScreen } from '@/features/vendor/screens/EarningsScreen';
import { clock } from '@/shared/api/instance';
import { lagosToday } from '@/shared/lib/lagosDay';

export function VendorEarnings() {
  const { vendor, openWeb } = useVendorSession();
  const q = useEarnings({ vendorId: vendor.id, kind: vendor.kind });
  const [refreshing, setRefreshing] = useState(false);
  return (
    <EarningsScreen
      labels={monthLabels(lagosToday(clock.serverNow()))}
      onOpenWeb={() => {
        openWeb('/vendor/dashboard/wallet');
      }}
      state={
        q.isPending
          ? { status: 'loading' }
          : q.isError
            ? { status: 'error', retry: () => void q.refetch() }
            : {
                status: 'ready',
                earnings: q.data,
                refreshing,
                refresh: () => {
                  setRefreshing(true);
                  void q.refetch().finally(() => {
                    setRefreshing(false);
                  });
                },
              }
      }
    />
  );
}
