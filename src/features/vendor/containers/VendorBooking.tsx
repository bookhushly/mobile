import { useVendorSession } from '@/features/vendor/hooks/VendorContext';
import { stayErrorWords, useBooking, useMoveBooking } from '@/features/vendor/hooks/useListings';

import { BookingScreen } from '@/features/vendor/screens/BookingScreen';

import { itemLoad, useWho } from '@/features/vendor/hooks/useVendorScreen';

export function VendorBooking({ id, onBack }: { id: string; onBack: () => void }) {
  const { switchToDesk } = useVendorSession();
  const who = useWho();
  const load = itemLoad(useBooking(who, id));
  const move = useMoveBooking(who, id);
  return (
    <BookingScreen
      busy={move.isPending}
      problem={move.isError ? stayErrorWords(move.error) : null}
      onBack={onBack}
      onFrontDesk={switchToDesk}
      onMove={(from, to) => {
        if (move.isPending) return;
        move.mutate({ from, to });
      }}
      state={load.status === 'ready' ? { status: 'ready', booking: load.data } : load}
    />
  );
}
