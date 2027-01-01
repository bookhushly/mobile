import type { QueryClient } from '@tanstack/react-query';

import { getTopup } from '@/features/customer/api/balanceApi';
import { isEnded, topupName } from '@/features/customer/domain/balance/addMoney';
import { customerKeys } from '@/features/customer/hooks/customerKeys';
import { isPayScreenOpen } from '@/features/customer/hooks/openPayScreens';
import { intentStore } from '@/features/customer/offline/intentStore';
import { topupStore, type Started } from '@/features/customer/offline/topupStore';
import { api } from '@/shared/api/instance';

/** What a top-up's page is held open as (`openPayScreens`). */
export const TOPUP = 'topup';

/**
 * It ended, so its key is done with, it isn't asked about again, and what was last read about
 * their money is out of date. Safe to do twice.
 */
export async function endTopup(
  qc: QueryClient,
  userId: string,
  { id, amount, method }: Started,
): Promise<void> {
  void qc.invalidateQueries({ queryKey: customerKeys.money(userId) });
  // If the phone can't, the server says the key is finished the next time it is sent.
  await intentStore.close(userId, topupName(amount, method)).catch(() => undefined);
  await topupStore.drop(userId, id).catch(() => undefined);
}

/**
 * Asks how each top-up started on this phone ended: the app may have closed on Paystack's page.
 * Not one with its page open: that page asks itself.
 */
export async function resumeTopups(
  qc: QueryClient,
  userId: string,
  live: () => boolean,
): Promise<void> {
  for (const started of await topupStore.list(userId)) {
    if (!live()) return;
    if (isPayScreenOpen(userId, TOPUP, started.id)) continue;
    const r = await getTopup(api, started.id);
    if (!live()) return;
    const ended = r.ok ? isEnded(r.value.status) : r.error.kind === 'notFound';
    if (ended) await endTopup(qc, userId, started);
  }
}
