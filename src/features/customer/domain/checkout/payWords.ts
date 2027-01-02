import { PAYMENT_TAKEN } from '@/features/customer/domain/checkout/walletPay';
import { plural } from '@/features/customer/domain/detailText';

// What Review and pay says at every step (owner, 2026-12-26: the states rule). The page and the
// ticket stay; only these words change. They say where the money is only as far as we know it.

export type PayWordsState =
  | 'review'
  | 'startError'
  | 'checking'
  | 'failed'
  | 'unconfirmed'
  | 'stillChecking'
  | 'holdEnded'
  | 'pendingElsewhere'
  | 'cancelled'
  | 'refunded';

export type PayStep = {
  at: 'done' | 'waiting' | 'next';
  title: string;
  sub: string | null;
};

export type PayWords = {
  /** The one status icon a state may have. */
  icon: 'warning' | 'danger' | null;
  title: string;
  line: string | null;
  steps: readonly PayStep[];
  /** Under "Chat with Nora"; null offers no chat. */
  help: string | null;
};

type Facts = {
  event: boolean;
  firstName: string | null;
  /** Paystack says a payment is still clearing (V4). */
  clearing: boolean;
  /** Paystack took it, but it doesn't match: our team is checking it. Comes with `clearing`. */
  taken?: boolean;
  /** The payment being checked, or sent back, is from their wallet. */
  wallet?: boolean;
  /** Sent back, and not there yet. */
  pending?: boolean;
  /** A start error's own words, and whether trying again is what it offers. */
  start?: { words: string; again: boolean };
};

const named = (s: string, first: string | null) => (first === null ? s : `${s}, ${first}`);

function steps(
  event: boolean,
  waiting: string,
  sub: string,
  paid = 'You went to Paystack to pay',
): readonly PayStep[] {
  return [
    { at: 'done', title: paid, sub: null },
    { at: 'waiting', title: waiting, sub },
    {
      at: 'next',
      title: event ? 'Your tickets are in Bookings' : 'Your stay is booked',
      sub: null,
    },
  ];
}

const NONE = { icon: null, line: null, steps: [], help: null } as const;
const SLOW = 'A bank transfer or USSD can take a few minutes';

/** Why they are back on the page: nothing was taken, and something isn't as it was shown. */
export const noticeWords = (words: string): PayWords =>
  words === PAYMENT_TAKEN ? TAKEN : { ...NONE, icon: 'warning', ...split(words) };
/** Good news that takes the heading's place. */
export const helloWords = (title: string, line: string): PayWords => ({ ...NONE, title, line });

/** "Couldn’t start payment. Check again." → the heading, and the rest under it. */
function split(words: string): { title: string; line: string | null } {
  const [first = words, ...rest] = words.split(/(?<=\.)\s+/);
  const line = rest.join(' ');
  return {
    title: first.replace(/\.$/, ''),
    line: line === '' ? null : line.endsWith('.') ? line : `${line}.`,
  };
}

/** The money is already out of their wallet, so this only says it isn't confirmed yet. */
const confirming = ({ event, firstName }: Facts, long: boolean): PayWords => ({
  icon: null,
  title: named(
    long ? 'We’re still confirming your booking' : 'We’re confirming your booking',
    firstName,
  ),
  line: 'You’ve paid from your wallet, and you won’t be charged again.',
  steps: steps(
    event,
    'We’re confirming your booking',
    long ? 'It’s taking longer than usual' : 'This is usually quick',
    'You paid from your wallet',
  ),
  help: long ? 'If you’re worried about your money' : null,
});

/** Nothing they do here moves it on, so there are no steps: who has it, and who can help. */
const TAKEN: PayWords = {
  icon: 'warning',
  ...split(PAYMENT_TAKEN),
  steps: [],
  help: 'If you’re worried about your money',
};
const TAKEN_STATES: ReadonlySet<PayWordsState> = new Set([
  'startError',
  'unconfirmed',
  'stillChecking',
  'pendingElsewhere',
]);

export function payWords(state: PayWordsState, f: Facts): PayWords {
  const { event, firstName: first } = f;
  if (f.taken === true && TAKEN_STATES.has(state)) return TAKEN;
  switch (state) {
    case 'review':
      return {
        ...NONE,
        title: named('Nearly yours', first),
        line: event ? 'Check your tickets, then pay.' : 'Check your stay, then pay.',
      };
    case 'startError': {
      // An earlier payment may still land: never "you weren't charged", never a plain Try again.
      if (f.clearing)
        return {
          icon: 'warning',
          title: named('Your earlier payment is still going through', first),
          line: 'We couldn’t check it just now. Paying again could charge you twice.',
          steps: [],
          help: 'If you’re worried about your money',
        };
      const help = 'If it keeps happening';
      if (f.start !== undefined && !f.start.again)
        return { icon: 'warning', steps: [], help, ...split(f.start.words) };
      return {
        icon: 'warning',
        title: named('Your payment didn’t start', first),
        // True whatever came before: Paystack's page never opened this time.
        line: 'You weren’t charged just now, and your booking is still here.',
        steps: [],
        help,
      };
    }
    case 'checking':
      if (f.wallet === true) return confirming(f, false);
      return {
        ...NONE,
        title: named('We’re checking your payment', first),
        line: 'It may still be going through, so please don’t pay again yet.',
        steps: steps(event, 'Waiting for Paystack’s answer', 'This can take a few minutes'),
      };
    case 'unconfirmed':
    case 'stillChecking':
    case 'pendingElsewhere': {
      if (f.wallet === true) return confirming(f, true);
      const help = 'If you’re worried about your money';
      if (f.clearing)
        return {
          icon: null,
          title: named('Your payment is still going through', first),
          line: 'Paying again now could charge you twice.',
          steps: steps(event, 'Waiting for the money to reach us', SLOW),
          help,
        };
      if (state === 'pendingElsewhere')
        return {
          icon: null,
          title: 'A payment for this booking is still open',
          line: 'If you didn’t finish it, try again in a few minutes.',
          steps: [],
          help,
        };
      return {
        icon: null,
        title: named('We can’t confirm your payment yet', first),
        line: 'If you paid, it’ll show in Bookings. Please don’t pay again yet.',
        steps: steps(event, 'Waiting for Paystack’s answer', SLOW),
        help,
      };
    }
    case 'refunded': {
      const back =
        f.wallet === true
          ? f.pending === true
            ? 'your money is on its way back to your wallet'
            : 'your money is back in your wallet'
          : f.pending === true
            ? 'your money is on its way back to you'
            : 'your money was sent back to you';
      return {
        ...NONE,
        title: named('This booking wasn’t paid', first),
        line: `It was cancelled, and ${back}.`,
        help: 'If you’re worried about your money',
      };
    }
    // Only when Paystack itself says failed or reversed (V1), so it may say "you weren't charged".
    case 'failed':
      return {
        icon: 'danger',
        title: named('That payment didn’t work', first),
        line: 'You weren’t charged. You can try again or use another card.',
        steps: [],
        help: 'If money left your bank',
      };
    case 'holdEnded':
      return {
        ...NONE,
        icon: 'warning',
        title: named('We’re no longer holding these dates', first),
        line:
          f.taken === true
            ? PAYMENT_TAKEN
            : f.clearing
              ? 'Your payment may still go through. Check Bookings before you book them again.'
              : 'Start again to book them.',
        help: f.taken === true ? TAKEN.help : null,
      };
    case 'cancelled':
      return {
        ...NONE,
        title: 'This booking was cancelled',
        // G2: a payment can land after a hold is swept; web flags it for a refund.
        line: 'If money left your account, it’ll be refunded. Check Bookings.',
        help: 'If you didn’t cancel it',
      };
  }
}

/** Names that already say what they are: "2 × VIP table for two", never "… tickets". */
const SELF_NAMED = /ticket|pass|table|seat/i;

/**
 * The ticket's stub: "2 Regular tickets" over "₦15,000 each" for one kind, "3 tickets" over
 * "2 Regular, 1 VIP" for several. Null when the kinds aren't known.
 */
export function ticketStub(
  details: Readonly<Record<string, number>> | null,
  total: number,
): { title: string; sub: string | null; each: number | null } | null {
  const kinds = Object.entries(details ?? {}).filter(
    ([name, n]) => name.trim() !== '' && Number.isInteger(n) && n > 0,
  );
  const [only] = kinds;
  if (only === undefined) return null;
  const count = kinds.reduce((sum, [, n]) => sum + n, 0);
  if (kinds.length > 1)
    return {
      title: plural(count, 'ticket', 'tickets'),
      sub: kinds.map(([name, n]) => `${String(n)} ${name}`).join(', '),
      each: null,
    };
  const [name] = only;
  return {
    title: SELF_NAMED.test(name)
      ? `${String(count)} × ${name}`
      : plural(count, `${name} ticket`, `${name} tickets`),
    sub: null,
    each: count > 1 && total > 0 && total % count === 0 ? total / count : null,
  };
}

/** The outline of a ticket `w` by `h` that tears across at `tear`, with a bite out of each side. */
export function ticketPath(w: number, h: number, tear: number, r: number, bite: number): string {
  const a = (radius: number, x: number, y: number, sweep: 0 | 1) =>
    `A${String(radius)} ${String(radius)} 0 0 ${String(sweep)} ${String(x)} ${String(y)}`;
  return [
    `M${String(r)} 0`,
    `H${String(w - r)}`,
    a(r, w, r, 1),
    `V${String(tear - bite)}`,
    a(bite, w, tear + bite, 0),
    `V${String(h - r)}`,
    a(r, w - r, h, 1),
    `H${String(r)}`,
    a(r, 0, h - r, 1),
    `V${String(tear + bite)}`,
    a(bite, 0, tear - bite, 0),
    `V${String(r)}`,
    a(r, r, 0, 1),
    'Z',
  ].join('');
}
