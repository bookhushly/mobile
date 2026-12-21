import { useWaitlist } from '@/features/customer/hooks/useWaitlist';
import { WaitlistPanel } from '@/features/customer/ui/WaitlistPanel';

type Props = {
  userId: string;
  eventId: string;
  /** The join answered 409 `tickets_available`: refetch the listing so booking shows. */
  onTicketsBack: () => void;
};

/** A sold-out event's waitlist (behind EVENT_WAITLIST_ENABLED; the screen decides when). */
export function EventWaitlist({ userId, eventId, onTicketsBack }: Props) {
  const w = useWaitlist(userId, eventId, onTicketsBack);
  return (
    <WaitlistPanel
      onList={w.onList}
      pending={w.pending}
      note={w.note}
      onJoin={w.join}
      onLeave={w.leave}
    />
  );
}
