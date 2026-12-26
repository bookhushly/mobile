/** What went back; `unconfirmed`: the status says so but no amount was recorded. */
export type MoneyBack = 'full' | 'part' | 'unconfirmed' | 'none';

/**
 * What went back. The amount decides: hotels store `refunded` whatever it was, and a cancel can
 * write the status before the refund is tried, the amount only once it went through. With no amount
 * (some older refunds too) it is `unconfirmed`: neither "refunded" nor "not refunded".
 */
export function moneyBack(row: {
  payment_status: string | null;
  total_amount: number | null;
  refund_amount?: number | null | undefined;
}): MoneyBack {
  if (row.payment_status !== 'refunded' && row.payment_status !== 'partially_refunded')
    return 'none';
  const back = row.refund_amount ?? 0;
  if (back <= 0) return 'unconfirmed';
  if (row.total_amount === null) return row.payment_status === 'refunded' ? 'full' : 'part';
  return back < row.total_amount ? 'part' : 'full';
}
