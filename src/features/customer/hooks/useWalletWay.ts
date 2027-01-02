import { useIsFocused } from 'expo-router';
import { useEffect, useState } from 'react';

import {
  walletChoice,
  walletStep,
  whatOf,
  withoutBalance,
  type PayFor,
  type WalletChoice,
  type WalletStep,
} from '@/features/customer/domain/checkout/walletChoice';
import { payTopup, useCredited, useShortBy } from '@/features/customer/hooks/payTopup';
import { useAddOptions } from '@/features/customer/hooks/useAddMoney';
import { useWalletBalance } from '@/features/customer/hooks/useBalance';
import { useBalanceHidden } from '@/features/customer/hooks/useBalanceHidden';

export type PayWay = 'card' | 'wallet';
export type WalletWay = {
  /** Null: paying works as it always has. */
  choice: WalletChoice | null;
  /** The card, until they pick the wallet or come back from adding money for this. */
  picked: PayWay;
  pick: (way: PayWay) => void;
  /** What the page does with the wallet picked; null with the card. */
  step: WalletStep | null;
  /** There is something in it to spend. */
  hasMoney: boolean;
  /** The wallet has been read, or couldn't be. */
  settled: boolean;
  /** Money has just come in and the balance is being read again: what is shown is from before. */
  updating: boolean;
  /** What they added for this booking. */
  credited: number | null;
  /** They are going to add what is missing. */
  add: () => void;
};

/**
 * The customer's wallet as a way to pay for one booking.
 *
 * `total`: what the page says they will pay; null while it isn't known.
 * `unsure`: a wallet payment got no clear answer, so it may have been taken. What was on screen
 * stays: a lower balance now would read as "you're short" and ask them to add money for something
 * they have paid for.
 */
export function useWalletWay(
  userId: string,
  pay: PayFor,
  {
    total,
    name,
    clearing = false,
    taken = false,
    unsure = false,
  }: {
    total: number | null;
    name: string | null;
    clearing?: boolean;
    taken?: boolean;
    unsure?: boolean;
  },
): WalletWay {
  const isFocused = useIsFocused();
  const credited = useCredited(userId, pay);
  // They went to add money for this, and it may come in after they are back here.
  const waiting = useShortBy(userId, pay) !== null && credited === null;
  const { wallet: current, seen, reading } = useWalletBalance(userId, isFocused, waiting);
  // One failed read never moves them from their wallet to the card: the server checks it anyway.
  // Not after adding money: the last one is from before it, and would ask for more.
  const wallet = current ?? (credited === null ? seen : null);
  const options = useAddOptions(userId, isFocused);
  const [chosen, setChosen] = useState<PayWay | null>(null);
  const canAdd = options.isError ? undefined : options.data;
  const what = whatOf(pay.type);
  const { hidden, load } = useBalanceHidden();
  useEffect(() => {
    void load();
  }, [load]);
  const settled =
    userId === '' || !((wallet === null && reading) || options.isPending || hidden === null);
  const now = settled ? walletChoice({ wallet, canAdd, total, what, clearing, taken }) : null;
  const [last, setLast] = useState(now);
  if (!unsure && now !== last && JSON.stringify(now) !== JSON.stringify(last)) setLast(now);
  // A page opened again has nothing from before: it offers the wallet only if it covers this, and
  // never asks for more.
  const fresh = now?.state === 'enough' ? now : null;
  const known = unsure ? (last ?? fresh) : now;
  const choice = known === null || hidden === false ? known : withoutBalance(known, what);
  const wants = chosen ?? (credited === null ? 'card' : 'wallet');
  const picked = choice === null || choice.state === 'off' ? 'card' : wants;
  const step =
    choice !== null && picked === 'wallet'
      ? walletStep({ choice, canAdd, what, name, credited })
      : null;
  return {
    choice,
    picked,
    pick: setChosen,
    step,
    hasMoney: (wallet?.known?.spendable ?? 0) > 0,
    settled,
    updating: credited !== null && reading,
    credited,
    add: () => {
      if (step?.action !== 'add') return;
      setChosen('wallet');
      payTopup.want(userId, pay, step.shortBy);
    },
  };
}
