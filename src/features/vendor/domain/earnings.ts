import { lagosToday, shortDate } from '@/shared/lib/lagosDay';

// Earnings (plan slice 5). Request-for-quote vendors are paid into a Bookhushly wallet, and
// Bookhushly pays the wallet out to their default payout account (the in-app withdraw was retired
// by web #274); hotels, apartments and events are paid to their bank by Paystack (web RAIL_A).

export type ActivityStatus = 'pending' | 'processing' | 'completed' | 'failed';

export type Activity = {
  id: string;
  /** payout: a job's money into the wallet; withdrawal: out to the bank (past ones, or Bookhushly's
   * payouts); bankPayout: Paystack. */
  kind: 'payout' | 'withdrawal' | 'bankPayout';
  title: string;
  at: string;
  /** Naira; withdrawals are shown as money out. */
  amount: number;
  status: ActivityStatus;
};

/**
 * The account the money goes to. Only the bank and the last four digits ever leave the API layer.
 * `unknown`: it couldn't be read (try again), which is never shown as "no account".
 */
export type PayoutAccount =
  /** `last4` is null when the server has too few digits to mask (web #282): show the bank alone. */
  | { state: 'set'; bankName: string; last4: string | null }
  | { state: 'none' }
  | { state: 'noDefault' }
  /** The server won't pay this vendor out now (403: not approved, suspended): not "try again". */
  | { state: 'refused' }
  | { state: 'unknown' };

export type Earnings = {
  rail: 'wallet' | 'bank';
  month: { now: number[]; then: number[]; daysInMonth: number };
  wallet: { available: number; held: number; heldJobs: number } | null;
  /** Where Bookhushly pays the wallet out (wallet) or Paystack pays (bank). */
  payoutAccount: PayoutAccount;
  activity: Activity[];
};

/** "GTBank •••• 1234", or "GTBank" when there are no digits to show. */
export const accountLabel = (a: { bankName: string; last4: string | null }) =>
  a.last4 === null ? a.bankName : `${a.bankName} •••• ${a.last4}`;

export function activityLine(a: Activity): string {
  const day = shortDate(lagosToday(Date.parse(a.at)));
  if (a.kind === 'payout') return `${day} · customer confirmed`;
  if (a.kind === 'bankPayout') return `${day} · paid to your bank`;
  switch (a.status) {
    case 'pending':
      return `${day} · being checked by Bookhushly`;
    case 'processing':
      return `${day} · on its way`;
    case 'completed':
      return `${day} · sent`;
    case 'failed':
      return `${day} · didn’t go through, money returned`;
  }
}
