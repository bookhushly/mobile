import {
  CalendarDays,
  CalendarPlus,
  DoorOpen,
  MessageCircle,
  Navigation,
  Phone,
  Star,
} from 'lucide-react-native';

import type { Stage } from '@/features/customer/domain/bookingMoment';
import type { BookingKind } from '@/features/customer/domain/myBookings';
import { callSupport, openMaps } from '@/features/customer/ui/links';
import type { CardAction } from '@/features/customer/ui/MomentCard';
import { CALL_SUPPORT_SHORT, CHAT_WITH_NORA } from '@/features/customer/ui/noraWords';

type Can = {
  /** The address or venue as written; null when there is nowhere to go (online, hidden). */
  directions: string | null;
  /** Opens the listing; absent when RLS hides it, or offline. */
  onView?: (() => void) | undefined;
  onReview?: (() => void) | undefined;
  onHelp?: (() => void) | undefined;
  /** The chat can't open: help is a call. */
  offline?: boolean;
};

const VIEW: Record<BookingKind, string> = {
  hotel: 'View hotel',
  apartment: 'View apartment',
  event: 'View event',
};

/** The one or two things to do now, by stage. The check-in code stays the page's own button. */
export function cardActions(stage: Stage, kind: BookingKind, can: Can): CardAction[] {
  const { directions, onView, onReview, onHelp, offline = false } = can;
  const out: CardAction[] = [];
  const ended = stage === 'after' || stage === 'over';
  if (stage === 'after' && onReview !== undefined)
    out.push({ label: 'Write a review', icon: Star, onPress: onReview });
  if (stage === 'during' && kind !== 'event' && onHelp !== undefined)
    out.push(
      offline
        ? { label: CALL_SUPPORT_SHORT, icon: Phone, onPress: callSupport }
        : { label: CHAT_WITH_NORA, icon: MessageCircle, onPress: onHelp },
    );
  if (!ended && directions !== null)
    out.push({
      label: 'Directions',
      icon: Navigation,
      hint: 'Opens maps',
      onPress: () => {
        openMaps(directions);
      },
    });
  // A stay can be booked again; an event that is over can only be looked at.
  if (onView !== undefined && out.length < 2)
    out.push(
      ended && kind !== 'event'
        ? { label: 'Book it again', icon: CalendarPlus, onPress: onView }
        : { label: VIEW[kind], icon: kind === 'event' ? CalendarDays : DoorOpen, onPress: onView },
    );
  return out;
}
