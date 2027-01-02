import type { Refusal } from '@/features/customer/domain/actionOutcome';
import { PAYMENT_TAKEN } from '@/features/customer/domain/checkout/walletPay';
import type { MoneyLine } from '@/features/customer/domain/bookingActions';
import type { ActionResult } from '@/features/customer/hooks/actionState';
import type { CancelQuote, CancelResult } from '@/features/customer/schemas/actions';
import { formatNaira } from '@/shared/lib/formatNaira';
import type { StatusTone } from '@/shared/theme';

// Spec E5–E8 wording. Refusals are in words (danger or warning); a lost answer, a rate limit or a
// sign-out is neutral and never reads as a refusal (E10). Raw server text is never shown.

export type Notice = { tone: StatusTone; message: string };

export const NOT_YOURS = 'This booking isn’t on your account.';
const SIGNED_OUT = 'Your session has ended. Sign in again to continue.';

export const MONEY_LINE: Record<MoneyLine, string> = {
  nothingCharged: 'You haven’t paid, so nothing is charged.',
  hotelFullRefund: 'You’ll get a full refund.',
  refundIfReversible: 'We’ll refund you if the payment can be reversed.',
};

/** A free ticket: no policy kept anything. */
export const NOTHING_PAID = 'You didn’t pay for this booking, so there’s nothing to refund.';

/** The money line once the server has said what is due; `money` is what this copy of it says. */
export function quoteLine(q: CancelQuote, money: MoneyLine | null): string | null {
  if (q.paid <= 0) {
    if (money === null) return null;
    return money === 'nothingCharged' ? MONEY_LINE.nothingCharged : NOTHING_PAID;
  }
  if (q.refund <= 0) return 'You won’t get a refund.';
  return q.refund < q.paid
    ? `You’ll get back ${formatNaira(q.refund)} of the ${formatNaira(q.paid)} you paid.`
    : `You’ll get back the full ${formatNaira(q.refund)}.`;
}

export const QUOTE_FAILED =
  'We couldn’t work out your refund. Check your connection and try again.';
export const QUOTE_FAILED_UNPAID =
  'We couldn’t check your booking. Check your connection and try again.';

/** The cancel result's refund line: only when the POST answered (a re-read knows nothing). */
export function cancelRefundLine(
  r: CancelResult | null,
  paid: boolean,
  quote: CancelQuote | null = null,
): string | null {
  if (r === null) return null;
  if (r.refunded) {
    // What was sent, which can be more than was shown (an event moved to another day meanwhile).
    const sent = r.refundAmount ?? quote?.refund ?? 0;
    // Crypto can't go back to the payer, so the server credits their wallet, already done by now.
    if (r.refundTo === 'wallet') {
      return `${sent > 0 ? formatNaira(sent) : 'Your refund'} has been added to your Bookhushly wallet.`;
    }
    const started = `Your refund${sent > 0 ? ` of ${formatNaira(sent)}` : ''} has been started.`;
    return r.refundTo === 'paymentMethod'
      ? `${started} It goes back to your payment method.`
      : started;
  }
  if (quote === null ? !paid : quote.paid <= 0) return null;
  // The server answers the same for a refund that failed and one it couldn't confirm in time.
  return quote !== null && quote.refund <= 0
    ? 'There’s no refund under this booking’s cancellation policy.'
    : 'We couldn’t confirm your refund. Contact us on bookhushly.com to check it.';
}

// The banner keeps this fixed line; RateLimitWait ticks the seconds beside it (UX review U1).
export const TOO_MANY = 'Too many tries. Wait a moment, then try again.';

type Failed<T> = Exclude<ActionResult<T>, { kind: 'done' }>;

// The parts every action shares; `refusal` gives the action's own words.
function notice<T>(
  o: Failed<T>,
  uncertain: string,
  refusal: (r: Refusal) => Notice,
  notDone = 'Something went wrong. Try again.',
): Notice {
  switch (o.kind) {
    case 'notDone':
      return { tone: 'neutral', message: notDone };
    case 'refused':
      return refusal(o.reason);
    case 'uncertain':
      return { tone: 'neutral', message: uncertain };
    case 'rateLimited':
      return { tone: 'neutral', message: TOO_MANY };
    case 'signedOut':
      return { tone: 'neutral', message: SIGNED_OUT };
  }
}

const danger = (message: string): Notice => ({ tone: 'danger', message });
const warning = (message: string): Notice => ({ tone: 'warning', message });

/** The server's ticket-sharing switch is off: the ticket and any send are unchanged. */
export const SHARING_OFF = 'Ticket sharing is turned off for now. Your ticket stays with you.';

export const HAS_SHARED_TICKETS =
  'Some tickets on this booking belong to friends now, so it can’t be changed.';

export const CANCEL_UNSURE = 'We couldn’t confirm whether your booking was cancelled. Check again.';
export const CANCEL_NOT_DONE = 'Couldn’t cancel your booking — try again.';
export const TRANSFER_NOT_DONE = 'Couldn’t send your tickets — try again.';
export const TRANSFER_UNSURE = 'We couldn’t confirm whether your tickets were sent. Check again.';

export function cancelNotice<T>(o: Failed<T>): Notice {
  return notice(
    o,
    CANCEL_UNSURE,
    (r) => {
      if (r === 'hasSharedTickets') return warning(HAS_SHARED_TICKETS);
      if (r === 'paymentTaken') return warning(PAYMENT_TAKEN);
      if (r === 'paymentInProgress') {
        return warning(
          'We’re still confirming a payment for this booking, so it can’t be cancelled yet. Check again in a few minutes.',
        );
      }
      if (r === 'eventPassed')
        return danger('This event has already started, so it can’t be cancelled.');
      if (r === 'checkInPassed')
        return danger('Check-in has passed, so this booking can’t be cancelled.');
      if (r === 'bookingChanged')
        return warning('This booking changed — go back and pull to refresh.');
      if (r === 'refundChanged') {
        return warning(
          'Your refund has changed, so nothing was cancelled. Check the amount, then decide.',
        );
      }
      if (r === 'forbidden' || r === 'notFound') return danger(NOT_YOURS);
      return danger('This booking can’t be cancelled now.');
    },
    CANCEL_NOT_DONE,
  );
}

export const REFUND_ALREADY = 'You’ve already asked for a refund for this booking.';

export function refundNotice<T>(o: Failed<T>): Notice {
  return notice(o, 'We couldn’t send your request. Check your connection and try again.', (r) => {
    if (r === 'alreadyRequested') return { tone: 'success', message: REFUND_ALREADY };
    if (r === 'hasSharedTickets') return warning(HAS_SHARED_TICKETS);
    if (r === 'forbidden' || r === 'notFound') return danger(NOT_YOURS);
    return danger('This booking can’t be refunded now.');
  });
}

export function transferNotice<T>(o: Failed<T>): Notice {
  return notice(
    o,
    TRANSFER_UNSURE,
    (r) => {
      if (r === 'hasSharedTickets') return warning(HAS_SHARED_TICKETS);
      if (r === 'forbidden' || r === 'notFound') return danger(NOT_YOURS);
      if (r === 'invalid') return danger('Check the email address and try again.');
      return danger('These tickets can’t be sent to that address right now.');
    },
    TRANSFER_NOT_DONE,
  );
}

export function reviewNotice<T>(o: Failed<T>): Notice {
  return notice(o, 'We couldn’t post your review. Check your connection and try again.', (r) => {
    if (r === 'notEligible') return warning('You can review after your stay or event.');
    if (r === 'invalid') return danger('Check your rating and comment, then try again.');
    return danger('This review couldn’t be posted.');
  });
}

// Ticket sharing (plan 2026-12-10, global constraints): these lines are exact.
export const NO_ACCOUNT =
  'No Bookhushly account uses that email. Ask them to sign up, then send it again.';
export const SHARING_CLOSED = 'Sending closes 2 hours before the event';
export const SHARE_NOT_DONE = 'Couldn’t send your ticket — try again.';
export const SHARE_UNSURE = 'We couldn’t confirm whether your ticket was sent. Check again.';
export const CANCEL_SEND_NOT_DONE = 'Couldn’t cancel the send — try again.';
export const CANCEL_SEND_UNSURE = 'We couldn’t confirm whether the send was cancelled. Try again.';

/** The send action's name: the row's button and the sheet's title. */
export const SEND_TO_FRIEND = 'Send to a friend';

/** Who sent a ticket when the server has no name: "A friend" opening a sentence. */
export const A_FRIEND = 'A friend';

/** "Ticket 2 · VIP": one ticket of a booking, in every row, sheet and label. */
export function ticketLabel(index: number, type: string): string {
  return `Ticket ${String(index)} · ${type}`;
}

/** The sender's name opening a sentence, else "A friend". */
export function senderName(name: string | null | undefined): string {
  return name?.trim() || A_FRIEND;
}

/** "Sent by Ada" on a received booking; no name reads "Sent by a friend". */
export function sentByLine(name: string): string {
  return name.trim() === '' ? 'Sent by a friend' : `Sent by ${name.trim()}`;
}

/** The review step's question. */
export function sendReviewTitle(email: string): string {
  return `Send this ticket to ${email}?`;
}

/** A send found ended without the friend taking it (declined, cancelled or expired). */
export const SEND_NOT_TAKEN = 'This send wasn’t taken, so the ticket is still yours.';

/** After a send: the ticket is still mine until they accept. */
export function sentWaitingTitle(email: string): string {
  return `Sent — waiting for ${email === '' ? 'your friend' : email} to accept`;
}

/** The decline question; no name reads "a friend’s". */
export function declineQuestion(name: string | null | undefined): string {
  const n = name?.trim() ?? '';
  return n === ''
    ? 'Decline a friend’s ticket? They can send it again.'
    : `Decline ${n}’s ticket? They can send it again.`;
}

/** A request named by a push or notification that couldn't be read: unknown, never refused. */
export const INCOMING_FAILED = 'Couldn’t load this request. Pull to refresh.';

/** A booking with a ticket waiting to be accepted (or with friends): its Manage actions are gone. */
export const SHARES_PENDING_LOCK =
  'Some tickets are with friends or waiting to be accepted, so this booking can’t be changed. Cancel the send to change it.';

/** "Waiting for {email} to accept"; no address from the server reads "your friend". */
export function waitingLine(email: string): string {
  return `Waiting for ${email === '' ? 'your friend' : email} to accept`;
}

/** "Sent to {email}"; no address from the server reads "a friend". */
export function sentLine(email: string): string {
  return `Sent to ${email === '' ? 'a friend' : email}`;
}

export function shareNotice<T>(o: Failed<T>): Notice {
  return notice(
    o,
    SHARE_UNSURE,
    (r) => {
      if (r === 'noAccount') return warning(NO_ACCOUNT);
      if (r === 'self') {
        return danger('That’s your own email. Enter the email of who you’re sending to.');
      }
      if (r === 'sharingClosed') return warning(SHARING_CLOSED);
      if (r === 'sharingOff') return warning(SHARING_OFF);
      if (r === 'alreadyUsed')
        return danger('This ticket has already been used, so it can’t be sent.');
      if (r === 'pendingExists') {
        return warning('This ticket is already waiting for someone to accept it.');
      }
      if (r === 'tooManyPending') {
        return warning('You have too many sends waiting. Wait for a reply or cancel one.');
      }
      if (r === 'forbidden' || r === 'notFound')
        return danger('This ticket isn’t on your account.');
      if (r === 'invalid') return danger('Check the email address and try again.');
      return danger('This ticket can’t be sent right now.');
    },
    SHARE_NOT_DONE,
  );
}

export function cancelShareNotice<T>(o: Failed<T>): Notice {
  return notice(
    o,
    CANCEL_SEND_UNSURE,
    // The hook re-reads the list on every refusal: nothing to pull.
    (r) => {
      if (r === 'notPending') return warning('This send was already answered.');
      if (r === 'forbidden') return danger('This ticket isn’t on your account.');
      if (r === 'notFound') return warning('This send is no longer waiting to be accepted.');
      if (r === 'sharingOff') return warning(SHARING_OFF);
      if (r === 'sharingClosed') return warning(SHARING_CLOSED);
      return danger('This send can’t be cancelled right now.');
    },
    CANCEL_SEND_NOT_DONE,
  );
}

export const RESPOND_NOT_DONE = 'Couldn’t update this request — try again.';
export const RESPOND_UNSURE = 'We couldn’t confirm your answer. Check again.';

/** `sender`: who sent the ticket (the server's name; empty reads "the sender"). */
export function respondNotice<T>(o: Failed<T>, sender: string | null = null): Notice {
  const from = sender?.trim() || 'the sender';
  return notice(
    o,
    RESPOND_UNSURE,
    (r) => {
      if (r === 'sharingClosed') {
        return warning(`It’s too close to the event to accept. The ticket stays with ${from}.`);
      }
      if (r === 'alreadyUsed') return danger('This ticket has already been used.');
      if (r === 'senderChanged') {
        return warning('The sender changed this ticket. Ask them to send it again.');
      }
      if (r === 'gone') return warning('This request is no longer available.');
      return danger('This request can’t be answered right now.');
    },
    RESPOND_NOT_DONE,
  );
}
