import { amountToAdd } from '@/features/customer/domain/balance/addMoney';
import type { Balance, CanAdd } from '@/features/customer/schemas/balance';
import { formatNaira } from '@/shared/lib/formatNaira';

// The wallet as a way to pay: whether to offer it, and what the page says once it is picked. The
// server works out the price and the balance again. Same rules as the website
// (`lib/checkout/wallet-choice.js`).

const kobo = (naira: number): number => Math.round(naira * 100);

export type PayType = 'hotel' | 'apartment' | 'event' | 'car_rental' | 'logistics' | 'security';
export type PayFor = { type: PayType; id: string };
const TYPES: readonly string[] = [
  'hotel',
  'apartment',
  'event',
  'car_rental',
  'logistics',
  'security',
] satisfies PayType[];
const isType = (type: string): type is PayType => TYPES.includes(type);

/** `hotel:<id>`: the booking they are adding money for. Only says it is well formed. */
export function readFor(value: unknown): PayFor | null {
  if (typeof value !== 'string') return null;
  const m = /^([a-z_]+):([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/i.exec(value);
  const [, type, id] = m ?? [];
  return type !== undefined && id !== undefined && isType(type) ? { type, id } : null;
}

/** What they are paying for, in the words of the page. */
export type What = 'stay' | 'tickets' | 'booking';
export const whatOf = (type: PayType): What =>
  type === 'event' ? 'tickets' : type === 'hotel' || type === 'apartment' ? 'stay' : 'booking';

export type WalletChoice = {
  /** `off`: shown with its reason, and can't be picked. */
  state: 'enough' | 'short' | 'off';
  label: string;
  line: string;
  shortBy: number;
};

/** Null: don't show it, and the other ways to pay work as they always have. */
export function walletChoice({
  wallet,
  canAdd,
  total,
  what,
  clearing = false,
  taken = false,
}: {
  /** Null while it isn't known. */
  wallet: Balance | null;
  canAdd: CanAdd | undefined;
  /** What the page says they will pay; null while that isn't known. */
  total: number | null;
  what: What;
  /** Another payment for this booking is still going through. */
  clearing?: boolean;
  /** That payment was taken, and our team is checking it. */
  taken?: boolean;
}): WalletChoice | null {
  if (wallet === null || wallet.known === null || wallet.vendor || wallet.locked) return null;
  if (canAdd?.vendor === true || total === null || !(total > 0)) return null;
  const { spendable } = wallet.known;
  const left = kobo(spendable) - kobo(total);
  const shortBy = Math.max(0, -left) / 100;
  const label = `Wallet, ${formatNaira(spendable)}`;
  const off = (line: string): WalletChoice | null =>
    spendable > 0 ? { state: 'off', label, line, shortBy } : null;
  if (taken) return off('Our team is checking your earlier payment');
  if (clearing) return off('Your earlier payment is still going through');
  if (left > 0)
    return { state: 'enough', label, line: `You’ll have ${formatNaira(left / 100)} left`, shortBy };
  if (left === 0)
    return {
      state: 'enough',
      label,
      line: `Exactly enough for this ${what === 'stay' ? what : 'booking'}`,
      shortBy,
    };
  if (canAdd?.enabled === true && amountToAdd(shortBy, canAdd).amount !== null)
    return { state: 'short', label, line: `You’re ${formatNaira(shortBy)} short`, shortBy };
  return off('Not enough for this booking');
}

/**
 * The same, for someone who hid their balance. "Exactly enough" would tell it too. What is missing
 * is still said: they can't pay without it.
 */
export const withoutBalance = (choice: WalletChoice, what: What): WalletChoice => ({
  ...choice,
  label: 'Wallet',
  line:
    choice.state === 'enough'
      ? `You have enough for this ${what === 'stay' ? what : 'booking'}`
      : choice.line,
});

export type Hello = { title: string; line: string };
export type WalletStep = { note: string; hello: Hello | null } & (
  { action: 'pay' } | { action: 'add'; amount: number; shortBy: number }
);

export const inWallet = (amount: number, name: string | null): string =>
  `Your ${formatNaira(amount)} is in your wallet${name === null ? '' : `, ${name}`}`;

/** What the page says and does once the wallet is picked. */
export function walletStep({
  choice,
  canAdd,
  what,
  name,
  credited,
}: {
  choice: WalletChoice;
  canAdd: CanAdd | undefined;
  what: What;
  name: string | null;
  /** What they have just added for this booking; null when they didn't. */
  credited: number | null;
}): WalletStep {
  const need =
    choice.state === 'short' && canAdd !== undefined ? amountToAdd(choice.shortBy, canAdd) : null;
  const hello =
    credited === null
      ? null
      : {
          title: inWallet(credited, name),
          line:
            need === null
              ? `You can pay for your ${what} now.`
              : `You still need ${formatNaira(choice.shortBy)} more for your ${what}.`,
        };
  if (need === null || need.amount === null || canAdd === undefined)
    return {
      action: 'pay',
      note:
        hello === null
          ? 'Paid straight away from your wallet'
          : 'Nothing is paid until you tap Pay',
      hello,
    };
  const note = {
    minimum: `The least you can add is ${formatNaira(canAdd.min)}. What’s left over stays in your wallet`,
    in_parts: `The most you can add at once is ${formatNaira(canAdd.max)}. Add this first, then the rest`,
    none: 'Add it, then come back here to pay',
  }[need.note ?? 'none'];
  return { action: 'add', amount: need.amount, shortBy: choice.shortBy, note, hello };
}
