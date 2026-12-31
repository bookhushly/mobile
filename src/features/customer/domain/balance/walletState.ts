import { shortWhen } from '@/features/customer/domain/balance/entryWords';
import type { Activity, Balance, CanWithdraw } from '@/features/customer/schemas/balance';
import { formatNaira } from '@/shared/lib/formatNaira';

// What the Wallet screen says: its state card and buttons, from what the server sends. The same
// words as the website (`lib/wallet/view.js`): money that moved is never called failed, and nothing
// is promised that we don't do.

const DAY_MS = 86_400_000;
/** How long news stays in the card. After that it is only in the list. */
const NEWS_MS = DAY_MS;
/** Money that came back may need them to do something, so it stays longer. */
const CAME_BACK_MS = 7 * DAY_MS;

export type Step = {
  label: string;
  note: string;
  state: 'done' | 'now' | 'next' | 'wait' | 'back';
};
export type WalletCard = {
  heading: string;
  line: string;
  steps: Step[];
  action: { label: string; to: 'bank' } | null;
  contact: boolean;
  /** What to tell us, when one entry is the matter. */
  reference?: string;
};

type Adding = { enabled: boolean };
export type About = {
  name: string | null;
  wallet: Balance;
  /** Undefined: not known (yet), which is never said to be off. */
  canAdd: Adding | undefined;
  canWithdraw: CanWithdraw | undefined;
  /** Null: nothing has happened yet. Undefined: the list isn't read yet. */
  latest: Activity | null | undefined;
  now: number;
};

const UNSETTLED = ['on_its_way', 'checking', 'problem'];
/** The entry the card is about: one still moving before a newer one that is finished. */
export const latestFor = (entries: readonly Activity[]): Activity | null =>
  entries.find((e) => UNSETTLED.includes(e.status)) ?? entries[0] ?? null;

export const step = (label: string, note: string, state: Step['state']): Step => ({
  label,
  note,
  state,
});
export const card = (
  heading: string,
  line: string,
  more: Partial<WalletCard> = {},
): WalletCard => ({
  heading,
  line,
  steps: [],
  action: null,
  contact: false,
  ...more,
});

/** Said on the Wallet page and on Withdraw alike. */
export const LOCKED = card(
  'Your wallet is locked',
  'Your money is still here, but you can’t use it until this is sorted out.',
  { contact: true },
);
export const onHold = ({ on_hold: held, spendable }: NonNullable<Balance['known']>): WalletCard =>
  card(
    `${formatNaira(held)} is on hold`,
    `It’s for a disputed payment. The card’s bank is looking into it${spendable === 0 ? '.' : ', and you can use the rest.'}`,
    { contact: true },
  );
export const cantBeSent = (amount: number): WalletCard =>
  card(
    `Your ${formatNaira(amount)} can’t be sent to a bank`,
    'You can still spend it on a booking. If you need it sent out, contact us.',
    { contact: true },
  );

type Place = { name: string; step: string; slow: boolean; bank: string | null };

/** Where a withdrawal goes, in few enough words for the card. */
function placeOf(title: string): Place {
  const toSource = /your card|the account it came from/i.test(title);
  const bank = /^(?!Your card)(.+?) ••••\d{4}/.exec(title)?.[1] ?? null;
  if (bank !== null)
    return {
      name: toSource ? 'where you sent it' : bank,
      step: toSource ? 'Your bank' : bank,
      slow: toSource,
      bank,
    };
  if (title.startsWith('Your card'))
    return { name: 'your card', step: 'Your card', slow: true, bank: null };
  if (toSource)
    return { name: 'the account it came from', step: 'Your account', slow: true, bank: null };
  return { name: 'your bank', step: 'Your bank', slow: false, bank: null };
}

type Said = { to: (words: string) => string; now: number };

/** One withdrawal, as the card tells it. */
export function withdrawalState(
  {
    title,
    amount,
    status,
    created_at,
  }: Pick<Activity, 'title' | 'amount' | 'status' | 'created_at'>,
  { to, now }: Said,
): WalletCard | null {
  const place = placeOf(title);
  const size = formatNaira(Math.abs(amount));
  const at = Date.parse(created_at);
  const asked = step('You asked', Number.isFinite(at) ? shortWhen(at, now) : '', 'done');
  switch (status) {
    case 'on_its_way': {
      const shows = place.name === 'where you sent it' ? 'your account' : place.name;
      return card(
        to(`${size} is on its way`),
        place.slow
          ? `It can take a few days to show in ${shows}.`
          : `We’ll tell you when it’s sent to ${place.name}.`,
        {
          steps: [
            asked,
            step('Sending', place.slow ? 'On its way' : 'Usually minutes', 'now'),
            step(place.step, 'Next', 'next'),
          ],
        },
      );
    }
    case 'checking':
      return card(
        to(`We’re checking with ${place.bank ?? 'your bank'}`),
        `Your ${size} isn’t confirmed yet. It arrives, or it comes back here. We’ll tell you either way.`,
        {
          steps: [
            asked,
            step('Sent', 'By Bookhushly', 'done'),
            step(place.step, 'Checking', 'wait'),
          ],
          contact: true,
        },
      );
    case 'partly_sent':
      return now - at > CAME_BACK_MS
        ? null
        : card(
            to('Part of your money came back'),
            'The rest was sent. What came back is in your wallet.',
            { contact: true },
          );
    case 'sent_back':
      return now - at > CAME_BACK_MS
        ? null
        : card(
            to('Your money came back'),
            `Your ${size} didn’t reach ${place.name}. It’s safe in your wallet.`,
            {
              steps: [
                asked,
                step('In your wallet', 'Back and safe', 'now'),
                step(place.step, 'Didn’t receive it', 'back'),
              ],
              action: place.bank === null ? null : { label: 'Check my bank account', to: 'bank' },
              contact: true,
            },
          );
    case 'done':
      return now - at > NEWS_MS
        ? null
        : card(
            to(`${size} was sent to ${place.name}`),
            place.slow
              ? 'It can take a few days to show.'
              : 'Your bank may take a little while to show it.',
          );
    default:
      return null;
  }
}

function newsState(latest: Activity, said: Said): WalletCard | null {
  const { to, now } = said;
  const size = formatNaira(Math.abs(latest.amount));
  if (latest.kind === 'withdrawal') return withdrawalState(latest, said);
  if (latest.kind === 'added' && latest.status === 'on_its_way')
    return card(
      to(`We’re confirming your ${size}`),
      'If you paid, we’ll tell you when it’s in your wallet. If you didn’t finish, nothing was taken.',
    );
  if (latest.status === 'problem')
    return card(
      to(`We’re looking into your ${size}`),
      'We received your payment but couldn’t add it to your wallet yet. You don’t need to pay again.',
      { contact: true },
    );
  if (latest.status !== 'done' || now - Date.parse(latest.created_at) > NEWS_MS) return null;
  if (latest.kind === 'refund')
    return card(
      to('Your refund is here'),
      latest.detail === null || latest.detail === ''
        ? `${size} is in your wallet.`
        : `From ${latest.title}`,
    );
  if (latest.kind === 'added')
    return card(to(`${size} is in your wallet`), 'Use it to pay for any booking.');
  return null;
}

/**
 * The card under the balance, or null when there is nothing to say. What stops them using their
 * money comes first, then money that is moving, then news.
 */
export function walletState({
  name,
  wallet,
  canAdd,
  canWithdraw,
  latest,
  now,
}: About): WalletCard | null {
  const to = (words: string) => (name === null || name === '' ? words : `${words}, ${name}`);
  const { balance, known } = wallet;

  if (known !== null && known.owed > 0) {
    const repay =
      canAdd?.enabled === true ? ' You can repay it by adding money by bank transfer.' : '';
    return card(
      `Your wallet owes ${formatNaira(known.owed)}`,
      `It’s for a disputed payment the bank gave back.${repay} Until then you can’t withdraw.`,
      { contact: true },
    );
  }
  if (wallet.locked) return LOCKED;
  if (known !== null && known.on_hold > 0) return onHold(known);
  const said = { to, now };
  if (latest != null && [...UNSETTLED, 'sent_back', 'partly_sent'].includes(latest.status)) {
    const moving = newsState(latest, said);
    if (moving !== null) return { ...moving, reference: latest.reference };
  }
  if (balance > 0 && canWithdraw?.enabled === false)
    return card(
      'Withdrawals aren’t open yet',
      `${to(`Your ${formatNaira(balance)} is safe here`)}. You can send it to your bank once they open.`,
      {
        steps: [
          step('In your wallet', 'Safe here', 'now'),
          step('Your bank', 'Not open yet', 'wait'),
        ],
      },
    );
  if (canWithdraw?.enabled === true && !(canWithdraw.amount > 0) && whyNothing(wallet) === 'stuck')
    return cantBeSent(known?.spendable ?? balance);
  if (latest != null) return newsState(latest, said);
  if (balance === 0 && latest === null)
    return card(
      to('Your wallet is ready'),
      canAdd?.enabled === true
        ? 'Add money to pay for bookings. Refunds can come here too.'
        : 'When a refund comes to your wallet, you’ll see it here.',
    );
  return null;
}

type Nothing = 'unknown' | 'locked' | 'on_hold' | 'stuck' | 'empty';

/** Why nothing can be sent out. `stuck`: it can be spent, but has nowhere it may be sent. */
export function whyNothing(wallet: Balance | undefined): Nothing {
  if (wallet === undefined) return 'unknown';
  if (wallet.locked) return 'locked';
  if (wallet.known === null) return wallet.balance > 0 ? 'unknown' : 'empty';
  if (wallet.known.spendable > 0) return 'stuck';
  return wallet.known.on_hold > 0 ? 'on_hold' : 'empty';
}

const NOTHING: Record<Nothing, string> = {
  unknown: 'You can’t withdraw right now',
  locked: 'Your wallet is locked',
  on_hold: 'Your money is on hold',
  stuck: 'It can’t be sent to a bank',
  empty: 'There’s nothing to withdraw',
};

function whyNotWithdraw(can: CanWithdraw | undefined, wallet: Balance | undefined): string | null {
  if (can === undefined) return null;
  if (!can.enabled) return 'Withdrawals aren’t open yet';
  if (can.owed > 0) return `Your wallet owes ${formatNaira(can.owed)}`;
  return can.amount > 0 ? null : NOTHING[whyNothing(wallet)];
}

export type WalletAction = {
  key: 'add' | 'withdraw' | 'bank' | 'help';
  enabled: boolean;
  why: string | null;
};

/** The buttons under the balance. While adding is off there is no Add money button. */
export function actionsFor({
  canAdd,
  canWithdraw,
  wallet,
}: {
  canAdd: Adding | undefined;
  canWithdraw: CanWithdraw | undefined;
  wallet: Balance | undefined;
}): WalletAction[] {
  const why = whyNotWithdraw(canWithdraw, wallet);
  const on = (key: WalletAction['key']): WalletAction => ({ key, enabled: true, why: null });
  return [
    ...(canAdd?.enabled === true ? [on('add')] : []),
    { key: 'withdraw', enabled: canWithdraw !== undefined && why === null, why },
    on('bank'),
    on('help'),
  ];
}

/** The one that is violet. */
export const primaryAction = (actions: readonly WalletAction[]): 'add' | 'withdraw' =>
  actions.some((a) => a.key === 'add') &&
  actions.find((a) => a.key === 'withdraw')?.enabled !== true
    ? 'add'
    : 'withdraw';

/** Instead of the state card while the wallet can't be read. `seen`: a balance is on screen. */
export const unreachable = ({ name, seen }: { name: string | null; seen: boolean }) => ({
  heading: `We can’t reach your wallet${name === null || name === '' ? '' : `, ${name}`}`,
  line: seen
    ? 'This is the last balance we showed you. Losing connection doesn’t change it.'
    : 'Your money is safe with us. We’d rather show nothing than a wrong amount.',
});
