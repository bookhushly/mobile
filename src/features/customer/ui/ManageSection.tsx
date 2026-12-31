import { bookingMoment } from '@/features/customer/domain/bookingMoment';
import { useRefundNote } from '@/features/customer/hooks/useRefundNote';
import { actionFacts, bookingOf, type ActionTarget } from '@/features/customer/ui/actionTarget';
import { BookingActions } from '@/features/customer/ui/BookingActions';
import { clock } from '@/shared/api/instance';
import type { IsoDate } from '@/shared/lib/lagosDay';

type Props = {
  userId: string;
  email: string;
  target: ActionTarget;
  today: IsoDate;
  onTransferred: () => void;
  onSeeWallet: () => void;
  reviewRequest?: 'waiting' | 'ready' | undefined;
  /** "Write a review" on the page's card. */
  reviewTaps: number;
};

/** "If your plans change": what a cancel gives back, then what can be done with the booking. */
export function ManageSection({ target, today, reviewRequest, ...p }: Props) {
  const { stage } = bookingMoment(bookingOf(target, today), { today, firstName: null });
  const f = actionFacts(target, today, clock.serverNow());
  const note = useRefundNote(
    p.userId,
    target.kind,
    target.row.id,
    f.paid && f.actions.includes('cancel'),
  );
  return (
    <BookingActions
      {...p}
      target={target}
      today={today}
      reviewRequest={reviewRequest}
      reviewInCard={stage === 'after'}
      refundNote={note}
    />
  );
}
