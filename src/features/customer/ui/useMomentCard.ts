import { bookingMoment, firstNameOf, type Moment } from '@/features/customer/domain/bookingMoment';
import { type MoneyBack } from '@/features/customer/domain/moneyBack';
import type { MyBooking } from '@/features/customer/domain/myBookings';
import { useReviewedSet } from '@/features/customer/hooks/useActionMarks';
import { useServerMinute } from '@/features/customer/hooks/useServerNow';
import { useProfile } from '@/features/customer/hooks/useProfile';
import type { ProfileRow } from '@/features/customer/schemas/profile';
import { actionFacts, type ActionTarget } from '@/features/customer/ui/actionTarget';
import { cardActions } from '@/features/customer/ui/cardActions';
import type { PayHandlers } from '@/features/customer/ui/BookingFrame';
import type { CardAction } from '@/features/customer/ui/MomentCard';
import { useOffline } from '@/features/customer/ui/useOffline';
import type { IsoDate } from '@/shared/lib/lagosDay';

type Args = {
  userId: string;
  booking: MyBooking;
  /** null: tickets a friend sent, which can't be managed or reviewed from here. */
  target: ActionTarget | null;
  today: IsoDate;
  checkOutTime?: string | null;
  directions: string | null;
  /** Hotels: the page shows a check-in code. */
  hasCode?: boolean;
  /** What was refunded, and nothing for a friend's tickets. */
  back?: MoneyBack;
  pay: PayHandlers;
  onHelp: () => void;
  onReview: () => void;
};

/** What the top card says and offers for one loaded booking. */
export function useMomentCard(a: Args): {
  moment: Moment;
  actions: CardAction[];
  profile: ProfileRow | null;
} {
  const { booking: b, today } = a;
  const { profile } = useProfile(a.userId);
  const reviewed = useReviewedSet(a.userId);
  const nowMs = useServerMinute();
  const offline = useOffline();
  const said = bookingMoment(b, {
    today,
    firstName: firstNameOf(profile?.name),
    checkOutTime: a.checkOutTime ?? null,
    nowMs,
    hasCode: a.hasCode === true,
    ...(a.back === undefined ? {} : { back: a.back }),
  });
  const f = a.target === null ? null : actionFacts(a.target, today, nowMs);
  const listingId = b.listingId ?? null;
  const done = listingId !== null && reviewed.has(listingId);
  const ask = f?.actions.includes('review') === true && reviewed.ready && !done;
  const moment =
    said.stage !== 'after'
      ? said
      : {
          ...said,
          sub: done
            ? 'Thanks for your review.'
            : ask
              ? `Your review helps the next ${b.kind === 'event' ? 'person' : 'guest'} choose.`
              : null,
        };
  return {
    moment,
    profile,
    actions: cardActions(said.stage, b.kind, {
      directions: a.directions,
      onView:
        listingId === null
          ? undefined
          : () => {
              a.pay.onBookAgain(b.kind, listingId);
            },
      onReview: ask ? a.onReview : undefined,
      onHelp: a.onHelp,
      offline,
    }),
  };
}
