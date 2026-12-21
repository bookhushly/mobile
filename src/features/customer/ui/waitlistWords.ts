// Copy for the event waitlist and following organisers (brief 2026-12-21). Whole sentences only.

export const JOIN_WAITLIST = 'Join the waitlist';
export const LEAVE_WAITLIST = 'Leave the waitlist';
export const SOLD_OUT = 'Sold out';
export const ON_WAITLIST = 'You’re on the waitlist';
export const WAITLIST_LINE = 'We’ll let you know if tickets come back.';
/** Spoken after leaving (the Join button comes back on its own). */
export const LEFT_WAITLIST = 'You’ve left the waitlist.';
export const TICKETS_BACK = 'Tickets are available again.';
export const JOIN_FAILED = 'Couldn’t join the waitlist. Try again.';
export const LEAVE_FAILED = 'Couldn’t leave the waitlist. Try again.';
export const EVENT_GONE = 'This event isn’t available any more.';
/** A refusal (400, 403): a retry won't help, so no "try again". */
export const JOIN_REFUSED =
  'We can’t add this account to the waitlist. Contact support if this keeps happening.';
export const LEAVE_REFUSED =
  'We can’t take this account off the waitlist. Contact support if this keeps happening.';

export const FOLLOW = 'Follow';
export const FOLLOWING = 'Following';
export const FOLLOW_HINT = 'Get told when they post a new event.';
export const FOLLOW_FAILED = 'Couldn’t update. Try again.';
export const FOLLOW_REFUSED = 'We can’t update this right now.';

export function followLabel(name: string): string {
  return `Follow ${name}`;
}
export function followingLabel(name: string): string {
  return `Following ${name}`;
}
/** Spoken after unfollowing. */
export function unfollowedLine(name: string): string {
  return `You’ve stopped following ${name}.`;
}
