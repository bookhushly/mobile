import { isQuoteKind } from '@/features/vendor/domain/vendorProfile';
import { EarningsOnWeb } from '@/features/vendor/ui/EarningsOnWeb';
import { monthLabels } from '@/features/vendor/domain/today';
import { useVendorSession } from '@/features/vendor/hooks/VendorContext';
import { useEarnings } from '@/features/vendor/hooks/useEarnings';
import { EarningsScreen } from '@/features/vendor/screens/EarningsScreen';
import { useLoad } from '@/features/vendor/hooks/useVendorScreen';
import { clock } from '@/shared/api/instance';
import { lagosToday } from '@/shared/lib/lagosDay';

function QuoteEarnings() {
  const { vendor, openWeb } = useVendorSession();
  const load = useLoad(useEarnings({ vendorId: vendor.id, kind: vendor.kind }));
  return (
    <EarningsScreen
      labels={monthLabels(lagosToday(clock.serverNow()))}
      onOpenWeb={() => {
        openWeb('/vendor/dashboard/wallet');
      }}
      state={load.status === 'ready' ? { ...load, earnings: load.data } : load}
    />
  );
}

export function VendorEarnings() {
  const { vendor, openWeb } = useVendorSession();
  if (isQuoteKind(vendor.kind)) return <QuoteEarnings />;
  return (
    <EarningsOnWeb
      onOpenWeb={() => {
        openWeb('/vendor/dashboard/payments');
      }}
    />
  );
}
