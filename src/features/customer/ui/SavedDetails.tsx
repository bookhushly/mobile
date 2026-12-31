import { QrCode, Ticket } from 'lucide-react-native';

import { bookingMoment, firstNameOf } from '@/features/customer/domain/bookingMoment';
import { directionsTo, eventDates, stayDates } from '@/features/customer/domain/detailText';
import { useServerMinute } from '@/features/customer/hooks/useServerNow';
import { useProfile } from '@/features/customer/hooks/useProfile';
import type { WalletEntry } from '@/features/customer/offline/wallet';
import { BookingFrame } from '@/features/customer/ui/BookingFrame';
import { cardActions } from '@/features/customer/ui/cardActions';
import { MomentCard } from '@/features/customer/ui/MomentCard';
import { NeedHelpRow } from '@/features/customer/ui/NeedHelpRow';
import { savedAtLabel } from '@/features/customer/ui/savedAt';
import { TicketList } from '@/features/customer/ui/TicketList';
import { lagosToday } from '@/shared/lib/lagosDay';
import { Banner, Button } from '@/shared/ui';

type Props = {
  entry: WalletEntry;
  /** The signed-in customer: a payment this device started shows as being checked (P21). */
  userId: string;
  savedAt: number | null;
  onBack: () => void;
  onRefresh: () => Promise<unknown>;
  onShowTickets: (bookingId: string) => void;
  onShowCheckInCode: (bookingId: string) => void;
  onHelp: () => void;
};

// C9/C17: the network load failed, so the saved copy shows: dates, place, tickets, check-in code.
export function SavedDetails({
  entry: e,
  userId,
  savedAt,
  onBack,
  onRefresh,
  onShowTickets,
  onShowCheckInCode,
  onHelp,
}: Props) {
  const place = e.place;
  const nowMs = useServerMinute();
  const today = lagosToday(nowMs);
  const { profile } = useProfile(userId);
  const tickets = e.tickets ?? [];
  const code = e.checkInCode ?? null;
  const saved =
    savedAt === null
      ? 'Showing saved details. Pull to refresh.'
      : `Showing saved details — last updated ${savedAtLabel(savedAt, nowMs)}. Pull to refresh.`;
  let footer;
  if (e.kind === 'event' && tickets.length > 0)
    footer = (
      <Button
        label="Show tickets"
        icon={Ticket}
        onPress={() => {
          onShowTickets(e.id);
        }}
      />
    );
  else if (e.kind === 'hotel' && code !== null && code !== '')
    footer = (
      <Button
        label="Show check-in code"
        icon={QrCode}
        onPress={() => {
          onShowCheckInCode(e.id);
        }}
      />
    );
  return (
    <BookingFrame
      booking={e}
      userId={userId}
      saved
      address={place}
      onBack={onBack}
      onRefresh={onRefresh}
      notice={<Banner tone="neutral" message={saved} />}
      footer={footer}
    >
      <MomentCard
        moment={bookingMoment(e, {
          today,
          firstName: firstNameOf(profile?.name),
          nowMs,
          hasCode: code !== null && code !== '',
        })}
        when={e.kind === 'event' ? eventDates(e) : stayDates(e, e.time, null)}
        // Only what works offline: Maps opens on its own.
        actions={cardActions('before', e.kind, {
          directions: directionsTo(e.kind === 'event' ? null : e.title, place, e.online === true),
        })}
      />
      {e.kind === 'event' ? <TicketList tickets={tickets} today={today} /> : null}
      <NeedHelpRow onPress={onHelp} />
    </BookingFrame>
  );
}
