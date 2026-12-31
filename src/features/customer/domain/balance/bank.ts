import type { WalletCard } from '@/features/customer/domain/balance/walletState';
import { codeOf, waiting, WITHDRAWALS_OFF } from '@/features/customer/domain/balance/withdraw';
import type { Bank, BankAccount, CanWithdraw } from '@/features/customer/schemas/balance';
import type { ApiError } from '@/shared/lib/errors';

// What My bank says about the account they typed. The bank is asked, and the account saved, in one
// step: there is no name to show before it. As on the website (`lib/wallet/bank-view.js`).

export type BankAnswer =
  /** Something they typed is wrong. */
  | { kind: 'field'; heading: string; line: string }
  /** It couldn't be checked, or they can't try again now. */
  | { kind: 'cant_check' | 'stop' | 'signed_out' | 'unknown'; heading: string; line: string }
  | { kind: 'identity' }
  /** It may have been saved, so read the saved one. */
  | { kind: 'look' };

export function bankAnswer(e: ApiError, bankName: string): BankAnswer {
  if (e.kind === 'auth')
    return {
      kind: 'signed_out',
      heading: 'You’re signed out',
      line: 'Sign in again to save your bank account.',
    };
  if (e.kind === 'rateLimited')
    return {
      kind: 'stop',
      heading: 'That’s too many tries for now',
      line: 'Your account wasn’t saved this time. Try again later, or contact us.',
    };
  switch (codeOf(e)) {
    case 'name_mismatch':
      return {
        kind: 'field',
        heading: 'This account isn’t in your name',
        line: 'Use one that matches the name on your ID.',
      };
    case 'unresolved_account':
    case 'bad_request':
      return {
        kind: 'field',
        heading: 'We can’t find this account',
        line: 'Check the bank and the 10 digits, then try again.',
      };
    case 'identity_required':
      return { kind: 'identity' };
    case 'banks_unavailable':
    case 'try_later':
    case 'unavailable':
      return {
        kind: 'cant_check',
        heading: 'We can’t check this account yet',
        line: `${bankName} isn’t answering right now. Your details are still here, so try again in a few minutes.`,
      };
    case null:
    default:
      return { kind: 'look' };
  }
}

export const NOT_CONFIRMED: BankAnswer = {
  kind: 'unknown',
  heading: 'We couldn’t confirm it was saved',
  line: 'Check your connection, then try again. It’s safe to save it twice.',
};

/** After an answer was lost: is the saved account the one they typed? */
export const isSavedAs = (
  saved: BankAccount | null,
  { bankName, accountNumber }: { bankName: string; accountNumber: string },
): boolean =>
  saved !== null && saved.bank_name === bankName && accountNumber.endsWith(saved.account_last4);

const KNOWN_AS: readonly [RegExp, string][] = [
  [/guaranty trust/i, 'gtbank gtb'],
  [/united bank for africa/i, 'uba'],
  [/first city monument/i, 'fcmb'],
];

/** Paystack lists over a hundred banks. Found by name, or by the short name people use. */
export function matchBanks(banks: readonly Bank[], query: string): Bank[] {
  const q = query.trim().toLowerCase();
  return banks.filter(({ name }) => {
    const known = KNOWN_AS.find(([full]) => full.test(name))?.[1] ?? '';
    return `${name} ${known}`.toLowerCase().includes(q);
  });
}

export type BankStep =
  | { show: 'saved'; state: WalletCard | null }
  | { show: 'stopped'; state: WalletCard }
  | { show: 'identity' | 'form'; state?: undefined };

/** What My bank shows. `can` may not be known: the server still checks. */
export function bankStep({
  account,
  can,
  now,
}: {
  account: BankAccount | null;
  can: CanWithdraw | undefined;
  now: number;
}): BankStep {
  if (account !== null) return { show: 'saved', state: waiting(account.usable_from, now) };
  if (can === undefined || can.identity_verified) return { show: 'form' };
  return can.enabled ? { show: 'identity' } : { show: 'stopped', state: WITHDRAWALS_OFF };
}
