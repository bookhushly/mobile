import { useQuery } from '@tanstack/react-query';

import { vendorSource } from '@/features/vendor/api/vendorSource';
import type { ServedKind } from '@/features/vendor/domain/vendorProfile';
import { vendorKeys } from '@/features/vendor/hooks/useVendor';
import { VendorError } from '@/features/vendor/hooks/useVendorRequests';
import { vendorRetry } from '@/features/vendor/hooks/vendorErrors';
import { clock } from '@/shared/api/instance';

type Who = { vendorId: string; kind: ServedKind };

/** Balance, what's held, activity and the payout account; Bookhushly pays out (no withdraw, #274). */
export function useEarnings({ vendorId, kind }: Who) {
  return useQuery({
    retry: vendorRetry,
    queryKey: vendorKeys.earnings(vendorId),
    queryFn: async () => {
      const r = await vendorSource.earnings(kind, clock.serverNow());
      if (!r.ok) throw new VendorError(r.error);
      return r.value;
    },
  });
}
