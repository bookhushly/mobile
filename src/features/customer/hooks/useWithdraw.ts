import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';

import { getBankAccount, withdraw, withdrawOptions } from '@/features/customer/api/balanceApi';
import {
  codeOf,
  doubtWords,
  earlierUnsure,
  splitFor,
  withdrawalName,
  withdrawAnswer,
  type Split,
} from '@/features/customer/domain/balance/withdraw';
import { customerKeys } from '@/features/customer/hooks/customerKeys';
import { intentStore } from '@/features/customer/offline/intentStore';
import type { BankAccount, Withdrawal } from '@/features/customer/schemas/balance';
import { api, clock } from '@/shared/api/instance';
import type { ApiError } from '@/shared/lib/errors';

/** Older than this when we asked: the server had it from an earlier try. */
const EARLIER_MS = 30_000;
const CANT_KEEP =
  'Your phone couldn’t save what we need to send it safely. Free up some space, then try again.';

const CANT_READ =
  'Your phone couldn’t check your earlier withdrawals. Close the app, open it again, then try again.';

/** What they are asked to confirm, kept as it was shown: the page may read new amounts behind it. */
export type Asked = Split & {
  /** The account named in the question. */
  bank: BankAccount | null;
  /** The split isn't the one they first saw. */
  changed: boolean;
  /** An earlier withdrawal of another amount never got an answer: how much it was. */
  earlier: number | null;
  /** We can't tell whether the money was taken. */
  doubt: { heading: string; line: string; signIn: boolean } | null;
};
export type Refused = { words: string; bank: boolean };
export type Sent = Withdrawal & { earlier: boolean };

function wordsOf(e: ApiError): string {
  const body = 'body' in e ? e.body : undefined;
  return typeof body === 'object' &&
    body !== null &&
    'error' in body &&
    typeof body.error === 'string'
    ? body.error
    : 'Nothing was taken. Check your wallet, then try again.';
}

/** Confirming and sending a withdrawal, so that the money can only move once. */
export function useWithdraw(userId: string) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [asked, setAsked] = useState<Asked | null>(null);
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState<Refused | null>(null);
  const [sent, setSent] = useState<Sent | null>(null);
  const sending = useRef(false);
  /** An earlier try for this question had no answer. */
  const unsure = useRef(false);
  const here = useRef(true);
  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
    };
  }, []);

  const refuse = (words: string, bank = false) => {
    setOpen(false);
    setRefused({ words, bank });
  };
  const doubtful = (about: Parameters<typeof doubtWords>[0]) => {
    const signIn = 'error' in about && about.error.kind === 'auth';
    setAsked((a) =>
      // From here on this withdrawal is the one in doubt, and the one to say so about.
      a === null ? a : { ...a, earlier: null, doubt: { ...doubtWords(about), signIn } },
    );
  };

  const attempt = async (a: Asked) => {
    const what = withdrawalName(a.amount);
    let kept: { key: string; isNew: boolean };
    try {
      kept = await intentStore.open(userId, what);
    } catch {
      if (unsure.current) doubtful({ refusal: CANT_KEEP });
      else refuse(CANT_KEEP);
      return;
    }
    const triedHere = unsure.current;
    // A key from before that was never closed: that try's answer was lost.
    const mayBeSent = triedHere || !kept.isNew;
    const askedAt = clock.serverNow();
    const r = await withdraw(api, { amount: a.amount, toBank: a.toBank, key: kept.key });
    // They left before the answer. The key is kept, so asking again shows them this withdrawal.
    if (!here.current) return;
    // Only on a definite answer. If the phone can't, the next try gets this withdrawal back.
    const close = () => intentStore.close(userId, what).catch(() => undefined);
    if (r.ok) {
      await close();
      const age = askedAt - Date.parse(r.value.created_at);
      setSent({ ...r.value, earlier: !triedHere && !kept.isNew && age > EARLIER_MS });
      setOpen(false);
      return;
    }
    const code = codeOf(r.error);
    switch (withdrawAnswer(r.error)) {
      case 'ask_again':
        unsure.current = true;
        doubtful({ error: r.error });
        return;
      case 'show_split': {
        unsure.current = mayBeSent;
        const next = await withdrawOptions(api);
        if (next.ok) qc.setQueryData(customerKeys.withdrawOptions(userId), next.value);
        const split = next.ok ? splitFor(next.value, a.amount, clock.serverNow()) : null;
        let bank = a.bank;
        if (split !== null && split.toBank > 0 && bank === null) {
          const saved = await getBankAccount(api);
          bank = saved.ok ? saved.value : null;
        }
        // Money for the bank is never asked about without the bank's name.
        const named = split !== null && (split.toBank === 0 || bank !== null);
        if (split !== null && split.problem === null && named) {
          setAsked({
            bank,
            amount: a.amount,
            toBank: split.toBank,
            toSource: split.toSource,
            changed: true,
            earlier: a.earlier,
            doubt: null,
          });
          return;
        }
        const words =
          'Where this money goes has changed, so nothing was taken this time. Check the amount, then try again.';
        if (mayBeSent) doubtful({ refusal: words });
        else refuse(words);
        return;
      }
      case 'refused': {
        // After a try with no answer, a refusal only speaks for itself, and that key is kept.
        if (!mayBeSent || code === 'idempotency_key_reused') await close();
        const words = wordsOf(r.error);
        unsure.current = mayBeSent;
        if (mayBeSent) doubtful({ refusal: words });
        else refuse(words, code === 'name_mismatch' || code === 'unresolved_account');
      }
    }
  };

  return {
    open,
    asked,
    busy,
    refused,
    sent,
    ask: async (split: Split, bank: BankAccount | null) => {
      const unanswered = await intentStore.unanswered(userId).catch(() => null);
      if (!here.current || sending.current) return;
      // One may be there that they should hear about first, so nothing is asked yet.
      if (unanswered === null) {
        refuse(CANT_READ);
        return;
      }
      const earlier = earlierUnsure(unanswered, split.amount, clock.serverNow());
      unsure.current = false;
      setRefused(null);
      setAsked({ ...split, bank, changed: false, earlier, doubt: null });
      setOpen(true);
    },
    close: () => {
      if (!sending.current) setOpen(false);
    },
    send: async () => {
      if (sending.current || asked === null) return;
      sending.current = true;
      setBusy(true);
      setAsked({ ...asked, doubt: null });
      try {
        await attempt(asked);
      } finally {
        sending.current = false;
        setBusy(false);
        void qc.invalidateQueries({ queryKey: customerKeys.money(userId) });
      }
    },
  };
}
