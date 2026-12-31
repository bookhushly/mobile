import { create } from 'zustand';

import type { PayFor } from '@/features/customer/domain/checkout/walletChoice';
import { registerAlwaysWipe } from '@/shared/lib/signOutGuard';

// Adding money for a booking, between its Pay page and Add money: how much it is short by, and
// what came in. In memory only, never a link parameter: with the price it gives away their
// balance. It only fills in the amount and the words, so losing it is harmless.

const keyOf = (userId: string, { type, id }: PayFor) => `${userId}:${type}:${id}`;

type Store = {
  short: Readonly<Record<string, number>>;
  credited: Readonly<Record<string, number>>;
};
const EMPTY: Store = { short: {}, credited: {} };
const useStore = create<Store>(() => EMPTY);

export const payTopup = {
  /** They are going to add money for it. */
  want(userId: string, pay: PayFor, shortBy: number): void {
    const key = keyOf(userId, pay);
    useStore.setState((s) => {
      const { [key]: _, ...credited } = s.credited;
      return { short: { ...s.short, [key]: shortBy }, credited };
    });
  },
  /** Our server says it is in. */
  credit(userId: string, pay: PayFor, amount: number): void {
    const key = keyOf(userId, pay);
    useStore.setState((s) => ({ credited: { ...s.credited, [key]: amount } }));
  },
  clear(): void {
    useStore.setState(EMPTY);
  },
};

export const useShortBy = (userId: string, pay: PayFor | null): number | null =>
  useStore((s) => (pay === null ? null : (s.short[keyOf(userId, pay)] ?? null)));
export const useCredited = (userId: string, pay: PayFor): number | null =>
  useStore((s) => s.credited[keyOf(userId, pay)] ?? null);

registerAlwaysWipe(() => {
  payTopup.clear();
  return Promise.resolve();
});
