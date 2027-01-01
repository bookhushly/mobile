import { shortWhen, stepTime } from '@/features/customer/domain/balance/entryWords';
import {
  cantBeSent,
  card,
  LOCKED,
  onHold,
  step,
  whyNothing,
  withdrawalState,
  type Step,
  type WalletCard,
} from '@/features/customer/domain/balance/walletState';
import type {
  Balance,
  BankAccount,
  CanWithdraw,
  Withdrawal,
  WithdrawalPart,
} from '@/features/customer/schemas/balance';
import type { ApiError } from '@/shared/lib/errors';
import { formatNaira } from '@/shared/lib/formatNaira';
import { lagosToday, weekdayLong } from '@/shared/lib/lagosDay';

// What Withdraw works out before it asks: where the money goes, what stops it, and what an answer
// means. The server decides all of it again. Same rules and words as the website
// (`lib/wallet/withdraw-view.js`).

/** Paystack sends nothing smaller, even to empty a wallet. */
const LEAST = 100;
const HOUR_MS = 3_600_000;

/**
 * Does a bank account still have to wait after a change? The server decides it to the second. A
 * phone's clock may be behind, so less than an hour is not called a wait: a first account, which
 * can be used at once, must never look like one.
 */
export const isWaiting = (usableFrom: string | null, now: number): boolean =>
  usableFrom !== null && Date.parse(usableFrom) - now > HOUR_MS;
const kobo = (naira: number): number => Math.round(naira * 100);

export type Problem =
  | 'withdrawals_off'
  | 'identity_required'
  | 'wallet_owes'
  | 'no_amount'
  | 'insufficient_balance'
  | 'below_minimum'
  | 'no_bank_account'
  | 'bank_account_waiting'
  | 'daily_limit';

function problemWith(
  can: CanWithdraw,
  { amount, toBank }: { amount: number; toBank: number },
  now: number,
): Problem | null {
  if (!can.enabled) return 'withdrawals_off';
  if (!can.identity_verified) return 'identity_required';
  if (can.owed > 0) return 'wallet_owes';
  if (!(amount > 0)) return 'no_amount';
  if (amount > kobo(can.amount)) return 'insufficient_balance';
  if (amount < kobo(LEAST) || (amount < kobo(can.min) && amount !== kobo(can.amount)))
    return 'below_minimum';
  if (toBank > 0 && can.bank_usable_from === null) return 'no_bank_account';
  if (toBank > 0 && isWaiting(can.bank_usable_from, now)) return 'bank_account_waiting';
  return can.left_today < 1 ? 'daily_limit' : null;
}

export type Source = CanWithdraw['to_source'][number];
/** What they are asked to confirm, in naira. */
export type Split = { amount: number; toBank: number; toSource: Source[] };

/** Bank money first, then back to the cards in the order the server listed them. */
export function splitFor(
  can: CanWithdraw,
  amount: number | null,
  now: number,
): Omit<Split, 'amount'> & { problem: Problem | null } {
  const asked = amount !== null && Number.isFinite(amount) ? kobo(amount) : 0;
  const toBank = can.to_source.length > 0 ? Math.min(asked, kobo(can.to_bank)) : asked;
  let left = asked - toBank;
  const toSource: Source[] = [];
  for (const source of can.to_source) {
    const part = Math.min(left, kobo(source.amount));
    if (part > 0) toSource.push({ ...source, amount: part / 100 });
    left -= part;
  }
  return {
    toBank: toBank / 100,
    toSource,
    problem: problemWith(can, { amount: asked, toBank }, now),
  };
}

/** Said when some of what they can spend has nowhere it may be sent back to. */
export function cantGoBack(known: Balance['known'], can: CanWithdraw): string | null {
  const stuck = known === null ? 0 : kobo(known.spendable) - kobo(can.amount);
  return can.enabled && !(can.owed > 0) && stuck > 0
    ? `${formatNaira(stuck / 100)} can’t be sent back. You can spend it, or contact us.`
    : null;
}

/**
 * What our server refuses with, having taken nothing. Any other answer may have come from
 * something in between, after the money was taken.
 */
const TOOK_NOTHING: readonly string[] = [
  'withdrawals_off',
  'try_later',
  'bad_request',
  'identity_required',
  'no_bank_account',
  'bank_account_waiting',
  'below_minimum',
  'daily_limit',
  'insufficient_balance',
  'wallet_locked',
  'funds_on_hold',
  'wallet_owes',
  'idempotency_key_reused',
  'name_mismatch',
  'unresolved_account',
];

/** What a withdrawal's key is kept under. Not the split: it can change while an answer is lost, and the money is the same. */
export const withdrawalName = (amount: number): string => `withdraw:${String(kobo(amount))}`;

const DAY_MS = 86_400_000;

/**
 * The newest withdrawal of another amount that never got an answer, or null. The same amount is
 * not one: its key is kept, so it can't be sent twice. After a day their wallet has long said how
 * it ended.
 */
export function earlierUnsure(
  unanswered: readonly { what: string; at: number }[],
  amount: number,
  now: number,
): number | null {
  const [newest] = unanswered
    .filter(({ what, at }) => what !== withdrawalName(amount) && now - at < DAY_MS)
    .flatMap(({ what, at }) => {
      const [, asked] = /^withdraw:(\d+)$/.exec(what) ?? [];
      return asked === undefined ? [] : [{ amount: Number(asked) / 100, at }];
    })
    .sort((a, b) => b.at - a.at);
  return newest?.amount ?? null;
}

/** Said before they send another amount: this one would be a second withdrawal. */
export const earlierWords = (amount: number): { heading: string; line: string } => ({
  heading: 'An earlier withdrawal may have gone through',
  line: `You asked for ${formatNaira(amount)} and we never heard back. Check your wallet before you send this one too.`,
});

export const codeOf = (e: ApiError): string | null => ('code' in e ? (e.code ?? null) : null);

/**
 * What an answer that isn't the withdrawal means. `ask_again` keeps the key: this try, or one
 * before it, may have taken the money.
 */
export function withdrawAnswer(e: ApiError): 'ask_again' | 'show_split' | 'refused' {
  const code = codeOf(e);
  if (e.kind === 'conflict' && code === 'split_changed') return 'show_split';
  return code !== null && TOOK_NOTHING.includes(code) ? 'refused' : 'ask_again';
}

const OFF = card(
  'Withdrawals aren’t open yet',
  'Your money is safe in your wallet. You can send it to your bank once they open.',
);

/** A changed bank account that can't be used yet, or null. A first one never waits. */
export function waiting(from: string | null, now: number): WalletCard | null {
  if (from === null || !isWaiting(from, now)) return null;
  const at = Date.parse(from);
  return card(
    `You can withdraw from ${weekdayLong(lagosToday(at))}`,
    'You changed your bank account, so we wait 3 days to keep your money safe.',
    {
      contact: true,
      steps: [
        step('In your wallet', 'Safe here', 'now'),
        step('New bank', `From ${shortWhen(at, now)}`, 'wait'),
      ],
    },
  );
}

/** ₦0 can go out, and which kind of nothing it is. */
function nothing(wallet: Balance | undefined): WalletCard {
  const known = wallet?.known ?? null;
  switch (whyNothing(wallet)) {
    case 'unknown':
      return card(
        'You can’t withdraw right now',
        'We couldn’t read all of your wallet. Your money is safe. Try again in a few minutes, or contact us.',
        { contact: true },
      );
    case 'locked':
      return LOCKED;
    case 'on_hold':
      return known === null ? LOCKED : onHold(known);
    case 'stuck':
      return cantBeSent(known?.spendable ?? 0);
    case 'empty':
      return card(
        'There’s nothing to withdraw',
        'When there’s money you can send out, you can do it here.',
      );
  }
}

/** What the page shows instead of the amount, or null. */
function stopped(can: CanWithdraw, now: number, wallet: Balance | undefined): WalletCard | null {
  if (!can.enabled) return OFF;
  if (can.owed > 0)
    return card(
      `Your wallet owes ${formatNaira(can.owed)}`,
      'It’s for a disputed payment the bank gave back. Until it’s repaid you can’t withdraw.',
      { contact: true },
    );
  if (wallet?.locked === true) return LOCKED;
  if (!(can.amount > 0)) return nothing(wallet);
  if (can.amount < LEAST)
    return card(
      `${formatNaira(can.amount)} is too little to send`,
      `The least a bank takes is ${formatNaira(LEAST)}. You can still spend it on a booking.`,
    );
  if (can.left_today < 1)
    return card(
      'That’s all for today',
      'You’ve made all your withdrawals for today. Try again tomorrow.',
    );
  if (can.identity_verified && can.to_bank > 0) return waiting(can.bank_usable_from, now);
  return null;
}

/**
 * The one thing Withdraw asks for now. Nobody is asked for their NIN, or a bank account, when
 * they couldn't withdraw anyway.
 */
export function withdrawStep(
  can: CanWithdraw,
  { now, wallet }: { now: number; wallet: Balance | undefined },
): { show: 'stopped'; state: WalletCard } | { show: 'identity' | 'bank' | 'amount' } {
  const state = stopped(can, now, wallet);
  if (state !== null) return { show: 'stopped', state };
  if (!can.identity_verified) return { show: 'identity' };
  const needsBank = can.to_bank > 0 || can.to_source.length === 0;
  return { show: needsBank && can.bank_usable_from === null ? 'bank' : 'amount' };
}

export const WITHDRAWALS_OFF = OFF;

/** The line under the amount. */
export function amountHint(
  can: CanWithdraw,
  problem: Problem | null,
): { words: string; wrong: boolean } {
  if (problem === 'below_minimum')
    return {
      words:
        can.amount < can.min
          ? `You can only withdraw all ${formatNaira(can.amount)}`
          : `The least you can withdraw is ${formatNaira(can.min)}`,
      wrong: true,
    };
  const most = `ou can withdraw up to ${formatNaira(can.amount)}`;
  return problem === 'insufficient_balance'
    ? { words: `That’s too much. Y${most}`, wrong: true }
    : { words: `Y${most}`, wrong: false };
}

export function placeName({
  destination,
  bank_name: bank,
  source,
  last4,
}: Pick<WithdrawalPart, 'destination' | 'bank_name' | 'source' | 'last4'>): string {
  const digits = last4 == null ? '' : ` ••••${last4}`;
  if (destination === 'bank') return `${bank ?? 'Your bank'}${digits}`;
  return source === 'card' ? `Your card${digits}` : 'The account it came from';
}
/** The same inside a sentence. */
export const inside = (name: string): string =>
  name.replace(/^Your/, 'your').replace(/^The account/, 'the account');

const STATUS: ReadonlyMap<string, string> = new Map([
  ['sending', 'on_its_way'],
  ['paid', 'done'],
  ['failed', 'sent_back'],
  ['reversed', 'sent_back'],
  ['partly_paid', 'partly_sent'],
]);

export type SentView = { heading: string; line: string; steps: Step[]; good: boolean };

/**
 * The answer's withdrawal, as the last screen tells it. It is usually on its way, but the same
 * confirmation sent again later brings back the first one, which may have ended since.
 * `earlier`: the server had it before they confirmed this time, so it isn't a new one.
 */
export function sentView(
  { amount, status, created_at, parts }: Withdrawal,
  { name, now, earlier = false }: { name: string | null; now: number; earlier?: boolean },
): SentView {
  const to = (words: string) => (name === null || name === '' ? words : `${words}, ${name}`);
  const title = parts.map((p, i) => (i === 0 ? placeName(p) : inside(placeName(p)))).join(' and ');
  // A status this version doesn't know is still on its way: never called failed.
  const state = STATUS.get(status) ?? 'on_its_way';
  const steps =
    withdrawalState({ title, amount, status: state, created_at }, { to, now })?.steps ?? [];
  if (state === 'partly_sent' || state === 'sent_back')
    return {
      heading: to(
        state === 'partly_sent' ? 'Part of your money came back' : 'Your money came back',
      ),
      line: 'What came back is in your wallet.',
      steps: [],
      good: false,
    };
  if (earlier)
    return {
      heading: to('You already sent this'),
      line: `You asked ${(stepTime(created_at, now) ?? 'before').replace('Today', 'today')}. We didn’t send it again.`,
      steps: state === 'done' ? [] : steps,
      good: true,
    };
  return state === 'done'
    ? {
        heading: to('It was sent'),
        line: 'Your bank may take a little while to show it.',
        steps: [],
        good: true,
      }
    : { heading: to('It’s on its way'), line: 'We’ll tell you when it’s sent.', steps, good: true };
}

/**
 * Said when we can't tell whether the money was taken. The key is kept, so trying again is safe.
 * `refusal`: why this try was refused, when one before it had no answer.
 */
export function doubtWords(about: { error: ApiError } | { refusal: string }): {
  heading: string;
  line: string;
} {
  if ('refusal' in about)
    return {
      heading: 'This try wasn’t sent',
      line: `${about.refusal} The one before it may have gone through, so check your wallet first.`,
    };
  if (about.error.kind === 'auth')
    return {
      heading: 'You’re signed out',
      line: 'Sign in again, then check your wallet to see if it went through.',
    };
  if (about.error.kind === 'rateLimited')
    return {
      heading: 'That’s too many tries for now',
      line: 'This try took nothing, but an earlier one may have gone through. Check your wallet first.',
    };
  return {
    heading: 'We don’t know yet if it went through',
    line: 'Try again and we’ll check. Your money is never sent twice.',
  };
}

const COUNT = ['', '', 'two', 'three', 'four', 'five'];
export type Place = { kind: string; amount: number; title: string; line: string };
export type ConfirmView = {
  heading: string;
  line: string | null;
  /** Empty when there is only one: the heading names it. */
  places: Place[];
  when: string | null;
  toBank: boolean;
};

/** The question before money is sent. */
export function confirmView(
  { amount, toBank, toSource }: Split,
  bank: BankAccount | null,
): ConfirmView {
  const named = [
    ...(toBank > 0
      ? [
          {
            kind: 'bank',
            amount: toBank,
            back: '',
            line: 'Usually there within minutes',
            name:
              bank === null
                ? 'your bank'
                : placeName({
                    destination: 'bank',
                    bank_name: bank.bank_name,
                    last4: bank.account_last4,
                  }),
          },
        ]
      : []),
    ...toSource.map((part) => ({
      kind: part.source,
      amount: part.amount,
      back: 'back ',
      line: 'Your bank can take a few days to show it',
      name: inside(placeName({ destination: 'source', source: part.source, last4: part.last4 })),
    })),
  ];
  const [only] = named;
  if (named.length === 1 && only !== undefined)
    return {
      heading: `Send ${formatNaira(amount)} ${only.back}to ${only.name}?`,
      line: null,
      places: [],
      when: only.line,
      toBank: toBank > 0,
    };
  return {
    heading: `Send ${formatNaira(amount)}?`,
    line: `It goes to ${COUNT[named.length] ?? String(named.length)} places`,
    places: named.map(({ kind, amount: part, back, line, name }) => ({
      kind,
      amount: part,
      title: `${formatNaira(part)} ${back}to ${name}`,
      line,
    })),
    when: null,
    toBank: toBank > 0,
  };
}
