import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';

import { sharesLock, type BookingAction } from '@/features/customer/domain/bookingActions';
import type { ActionResult } from '@/features/customer/hooks/actionState';
import { customerKeys } from '@/features/customer/hooks/customerKeys';
import { sentNotice } from '@/features/customer/hooks/sentNotice';
import { useUnsettled } from '@/features/customer/hooks/unsettled';
import {
  useCancelBooking,
  usePostReview,
  useRefundRequest,
  useTransferTickets,
  type TransferDone,
} from '@/features/customer/hooks/useBookingActions';
import type { RefundLine } from '@/features/customer/hooks/useRefundNote';
import { useCancelQuote } from '@/features/customer/hooks/useCancelQuote';
import type { ProfileRow } from '@/features/customer/schemas/profile';
import { HAS_SHARED_TICKETS, SHARES_PENDING_LOCK } from '@/features/customer/ui/actionText';
import { actionFacts, type ActionTarget } from '@/features/customer/ui/actionTarget';
import { CancelSheet } from '@/features/customer/ui/CancelSheet';
import { ManageBooking } from '@/features/customer/ui/ManageBooking';
import { RefundSheet } from '@/features/customer/ui/RefundSheet';
import { ReviewSheet } from '@/features/customer/ui/ReviewSheet';
import { TransferSheet } from '@/features/customer/ui/TransferSheet';
import { clock } from '@/shared/api/instance';
import type { IsoDate } from '@/shared/lib/lagosDay';
import { maskEmail } from '@/shared/lib/maskEmail';
import { useNoSheetOpen } from '@/shared/ui';

/** A review request gives up on opening the form if the booking takes longer than this to load. */
export const REVIEW_WAIT_MS = 5000;
/** iOS: leave this long after closing the sheet if its dismissal never arrives. */
export const LEAVE_FALLBACK_MS = 600;

type Props = {
  userId: string;
  /** The session email: never a transfer recipient. */
  email: string;
  target: ActionTarget;
  today: IsoDate;
  /** After a transfer: leave the booking (it is no longer this user's). */
  onTransferred: () => void;
  /** The refund went to the wallet: opens it, once the sheet is gone. */
  onSeeWallet: () => void;
  /**
   * From a review request: open the review form once `target` is fresh (`ready`), if a review can
   * still be left. It ends for good when the user picks an action or the wait runs out.
   */
  reviewRequest?: 'waiting' | 'ready';
  /** The page's top card asks for the review: no second row for it here. */
  reviewInCard?: boolean;
  /** Counts the card's "Write a review" taps: each new one opens the form. */
  reviewTaps?: number;
  refundNote?: RefundLine;
};

// Spec E9: the Manage booking rows and their sheets. One sheet at a time; a sheet closes before
// the screen navigates (iOS: after it has slid away).
export function BookingActions({
  userId,
  email,
  target,
  today,
  onTransferred,
  onSeeWallet,
  reviewRequest,
  reviewInCard = false,
  reviewTaps = 0,
  refundNote = null,
}: Props) {
  const { kind, row } = target;
  const nowMs = clock.serverNow();
  const f = actionFacts(target, today, nowMs);
  const lock = target.kind === 'event' ? sharesLock(target.row, today, nowMs) : null;
  const lockNote =
    lock === 'pending' ? SHARES_PENDING_LOCK : lock === 'sent' ? HAS_SHARED_TICKETS : null;
  const cancel = useCancelBooking(userId, kind, row.id);
  const refund = useRefundRequest(userId, row.id);
  const transfer = useTransferTickets(userId, row.id);
  const review = usePostReview(userId, f.review);
  const qc = useQueryClient();
  const [open, setOpen] = useState<BookingAction | null>(null);
  // Waits for this phone's list of reviewed places, so a request already answered opens no form.
  const noSheetOpen = useNoSheetOpen();
  const [reviewAnswered, setReviewAnswered] = useState(false);
  if (reviewRequest === 'ready' && !reviewAnswered && review.ready && noSheetOpen) {
    setReviewAnswered(true);
    if (f.actions.includes('review') && !review.reviewed) setOpen('review');
  }

  const [tapsSeen, setTapsSeen] = useState(reviewTaps);
  if (reviewTaps !== tapsSeen) {
    setTapsSeen(reviewTaps);
    setReviewAnswered(true);
    if (f.actions.includes('review')) setOpen('review');
  }

  // A form that covers the page long after the tap is worse than none: the row is still there.
  useEffect(() => {
    if (reviewRequest !== 'waiting') return;
    const t = setTimeout(() => {
      setReviewAnswered(true);
    }, REVIEW_WAIT_MS);
    return () => {
      clearTimeout(t);
    };
  }, [reviewRequest]);

  // A transfer that landed: navigate once the sheet is gone. If the screen unmounts first (the
  // booking query was dropped), navigate from the cleanup instead.
  const leaving = useRef<'transferred' | 'wallet' | null>(null);
  const onLeave = useRef({ transferred: onTransferred, wallet: onSeeWallet });
  useEffect(() => {
    onLeave.current = { transferred: onTransferred, wallet: onSeeWallet };
  }, [onTransferred, onSeeWallet]);
  // iOS: Modal `onDismiss` has been missed under the New Architecture; leave anyway after this.
  const fallback = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (fallback.current !== null) clearTimeout(fallback.current);
      // Someone already on their way elsewhere isn't pulled to the wallet.
      if (leaving.current === 'transferred') onLeave.current.transferred();
      leaving.current = null;
    },
    [],
  );
  function leave() {
    if (fallback.current !== null) clearTimeout(fallback.current);
    fallback.current = null;
    const to = leaving.current;
    if (to === null) return;
    leaving.current = null;
    onLeave.current[to]();
  }
  function closeThenLeave(to: 'transferred' | 'wallet') {
    leaving.current = to;
    setOpen(null);
    if (Platform.OS !== 'ios') {
      leave();
      return;
    }
    fallback.current = setTimeout(leave, LEAVE_FALLBACK_MS);
  }
  function afterTransfer(o: ActionResult<TransferDone> | null) {
    if (o?.kind !== 'done') return;
    const to = o.value.transferredTo;
    // Keyed by user (security S1); also tells the details screen not to read "not yours".
    sentNotice.set(userId, row.id, to === '' ? null : maskEmail(to));
    closeThenLeave('transferred');
  }

  const latch = useUnsettled(userId, kind, row.id);
  const unsettledCancel = latch?.action === 'cancel' ? latch : null;
  const unsettledTransfer = latch?.action === 'transfer' ? latch : null;
  // Ruling (a): while a lost cancel or transfer is unsettled, Cancel, Transfer and Refund all open
  // the sheet of the action actually sent, so its own Check again (and side effects) settles it.
  const openAction = (a: BookingAction) => {
    setReviewAnswered(true);
    setOpen(
      latch !== null && a !== 'review' && (latch.action === 'cancel' || latch.action === 'transfer')
        ? latch.action
        : a,
    );
  };
  // Asked while the sheet is open and the booking still stands: a cancel that landed, or whose
  // answer was lost, has nothing left to ask. It stays on while a cancel is sent (which sets the
  // latch), so the amount isn't asked for again. Unpaid bookings ask too: the payment may have
  // landed since this copy was read.
  const quote = useCancelQuote(
    userId,
    kind,
    row.id,
    open === 'cancel' &&
      (unsettledCancel === null || cancel.state.kind === 'sending') &&
      cancel.state.kind !== 'done',
    f.money === 'nothingCharged',
  );
  const profile = qc.getQueryData<ProfileRow | null>(customerKeys.profile(userId));
  const ownEmails = [email, profile?.email ?? ''].filter((e) => e !== '');

  const close = (reset: () => void) => () => {
    reset();
    setOpen(null);
  };

  return (
    <>
      <ManageBooking
        actions={reviewInCard ? f.actions.filter((a) => a !== 'review') : f.actions}
        refundRequested={refund.requested}
        reviewed={review.reviewed}
        onOpen={openAction}
        lockNote={lockNote}
        refundNote={refundNote}
      />
      <CancelSheet
        visible={open === 'cancel'}
        kind={kind}
        title={f.title}
        when={f.when}
        money={f.money}
        paid={f.paid}
        quote={quote.state}
        state={cancel.state}
        unsettled={unsettledCancel !== null}
        onCancel={() => {
          // Only an amount of paid money is agreed to: if a payment lands after "you haven't paid",
          // the server must refuse and show it, not take 0 as a yes.
          const q = quote.state.kind === 'ready' ? quote.state.quote : null;
          const shown = q !== null && q.paid > 0 ? q.refund : null;
          void cancel.cancel(shown).then((o) => {
            if (o?.kind !== 'refused' || o.reason !== 'refundChanged') return;
            quote.refetch();
            void qc.invalidateQueries({ queryKey: customerKeys.refundNote(userId, kind, row.id) });
          });
        }}
        onRetryQuote={quote.refetch}
        onRecheck={() => {
          void cancel.recheck();
        }}
        onClose={close(cancel.reset)}
        onSeeWallet={() => {
          cancel.reset();
          closeThenLeave('wallet');
        }}
        onDismissed={leave}
      />
      <RefundSheet
        visible={open === 'refund'}
        title={f.title}
        when={f.when}
        state={refund.state}
        onSend={(reason) => {
          void refund.send(reason);
        }}
        onClose={close(refund.reset)}
      />
      <TransferSheet
        visible={open === 'transfer'}
        title={f.title}
        when={f.when}
        tickets={f.tickets}
        ownEmails={ownEmails}
        state={transfer.state}
        unsettled={unsettledTransfer}
        onTransfer={(to) => {
          void transfer.transfer(to).then(afterTransfer);
        }}
        onRecheck={() => {
          void transfer.recheck().then(afterTransfer);
        }}
        onReset={transfer.reset}
        onClose={close(transfer.reset)}
        onDismissed={leave}
      />
      <ReviewSheet
        visible={open === 'review'}
        title={f.title}
        when={f.when}
        state={review.state}
        onPost={(rating, comment) => {
          void review.post(rating, comment);
        }}
        onClose={close(review.reset)}
      />
    </>
  );
}
