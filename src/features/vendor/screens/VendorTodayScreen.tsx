import { isQuoteKind } from '@/features/vendor/domain/vendorProfile';
import { useVendorSession } from '@/features/vendor/hooks/VendorContext';
import { useVendorToday } from '@/features/vendor/hooks/useVendorToday';
import { QuoteTodayScreen } from '@/features/vendor/screens/QuoteTodayScreen';
import { ApartmentToday } from '@/features/vendor/containers/ApartmentToday';
import { EventToday } from '@/features/vendor/containers/EventToday';
import { HotelToday } from '@/features/vendor/containers/HotelToday';
import { KIND_WORD } from '@/features/vendor/ui/kindWords';
import { useLoad } from '@/features/vendor/hooks/useVendorScreen';
import { clock } from '@/shared/api/instance';
import { lagosToday } from '@/shared/lib/lagosDay';

type Nav = {
  onOpenRequests: () => void;
  onOpenRequest: (id: string) => void;
  onOpenJobs: () => void;
  onOpenJob: (id: string) => void;
  onOpenEarnings: () => void;
  onOpenBookings: () => void;
  onOpenBooking: (id: string) => void;
  onOpenEvents: () => void;
};

function QuoteToday({ onOpenRequests, onOpenRequest, onOpenJobs, onOpenJob, onOpenEarnings }: Nav) {
  const { vendor } = useVendorSession();
  const load = useLoad(useVendorToday(vendor.id, vendor.kind));
  const nowMs = clock.serverNow();
  return (
    <QuoteTodayScreen
      businessName={vendor.name}
      kindWord={KIND_WORD[vendor.kind]}
      today={lagosToday(nowMs)}
      nowMs={nowMs}
      state={load}
      onOpenRequests={onOpenRequests}
      onOpenRequest={(r) => {
        onOpenRequest(r.id);
      }}
      onOpenJobs={onOpenJobs}
      onOpenJob={(j) => {
        onOpenJob(j.id);
      }}
      onOpenEarnings={onOpenEarnings}
    />
  );
}

/** Today for the signed-in business: each kind gets its own. */
export function VendorTodayScreen(nav: Nav) {
  const { vendor } = useVendorSession();
  if (isQuoteKind(vendor.kind)) return <QuoteToday {...nav} />;
  switch (vendor.kind) {
    case 'hotel':
      return <HotelToday {...nav} />;
    case 'apartment':
      return <ApartmentToday {...nav} />;
    case 'event':
      return <EventToday {...nav} />;
  }
}
