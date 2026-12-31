// What a car rental write's outcome says. Transient failures always say "try again", never a
// refusal (CLAUDE.md); a refusal names what happened and what's safe.

export const CAR_TRY_AGAIN = 'Couldn’t reach Bookhushly. Check your connection and try again.';

const REFUSED: Record<string, string> = {
  bad_request: 'Some answers need a change. Check them and try again.',
  request_not_open: 'This request isn’t taking quotes any more.',
  offer_unavailable: 'That quote isn’t available any more. Choose another one.',
  not_cancellable: 'This request can’t be cancelled now.',
  too_early: 'You can confirm this from the day it’s booked for.',
  already_reviewed: 'You’ve already reviewed this.',
  forbidden: 'This request isn’t on your account.',
  not_found: 'This request wasn’t found.',
};

/** Web answers this when the company hasn't said it is done yet, whatever the service. */
const NOT_DONE = {
  car: 'The company hasn’t marked the trip done yet.',
  logistics: 'The company hasn’t marked it delivered yet.',
  security: 'The company hasn’t marked the job done yet.',
} as const;

export function carRefusedWords(code: string, service: keyof typeof NOT_DONE = 'car'): string {
  if (code === 'not_completable') return NOT_DONE[service];
  return REFUSED[code] ?? 'Something went wrong on our side. Try again in a few minutes.';
}
