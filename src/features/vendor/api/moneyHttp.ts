import { earningsFrom, payoutAccountFrom } from '@/features/vendor/api/mapVendor';
import type { Earnings } from '@/features/vendor/domain/earnings';

import {
  bankAccountsBody,
  transactionsBody,
  walletBody,
  type ApiJob,
} from '@/features/vendor/schemas/vendorApi';

import { ok } from '@/shared/lib/result';
import type { R, Requester } from '@/features/vendor/api/vendorHttpCommon';

/**
 * The wallet: balance, what's held, activity, and the payout account Bookhushly pays it out to.
 * There is no withdraw: web #274 retired it (`POST /api/wallet/withdraw` refuses with a 409).
 */
export function createMoneyHttp(c: Requester, jobsRaw: () => R<ApiJob[]>) {
  const transactions = () =>
    c.request('/api/wallet/transactions?limit=100', { schema: transactionsBody });

  async function earnings(nowMs: number): R<Earnings> {
    const [w, j, t, b] = await Promise.all([
      c.request('/api/wallet', { schema: walletBody }),
      jobsRaw(),
      transactions(),
      c.request('/api/wallet/bank-accounts', { schema: bankAccountsBody }),
    ]);
    if (!w.ok) return w;
    if (!j.ok) return j;
    if (!t.ok) return t;
    // A failed account read must not hide the money; it shows as "couldn't load", not "none".
    return ok(
      earningsFrom({
        balance: w.value.data.balance,
        jobs: j.value,
        transactions: t.value.data,
        payoutAccount: payoutAccountFrom(b.ok ? b.value.data : null),
        nowMs,
      }),
    );
  }

  return { earnings };
}
