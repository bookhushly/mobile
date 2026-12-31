import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';

import { getBankAccount, listBanks, saveBankAccount } from '@/features/customer/api/balanceApi';
import {
  bankAnswer,
  isSavedAs,
  NOT_CONFIRMED,
  type BankAnswer,
} from '@/features/customer/domain/balance/bank';
import { customerKeys } from '@/features/customer/hooks/customerKeys';
import { moneyQuery, read } from '@/features/customer/hooks/useBalance';
import type { Bank } from '@/features/customer/schemas/balance';
import { api } from '@/shared/api/instance';

const SIX_HOURS_MS = 6 * 3_600_000;

export function useBanks(userId: string, wanted: boolean) {
  return useQuery({
    ...moneyQuery,
    queryKey: customerKeys.banks(userId),
    queryFn: () => read(listBanks(api)),
    enabled: wanted && userId !== '',
    staleTime: SIX_HOURS_MS,
  });
}

/** Saves the account they typed. The number is only ever in the form and in the request. */
export function useSaveBank(userId: string, onSaved: () => void) {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<BankAnswer | null>(null);
  const sending = useRef(false);

  const save = async (bank: Bank, accountNumber: string) => {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    const r = await saveBankAccount(api, { bankCode: bank.code, accountNumber });
    let saved = r.ok ? r.value : null;
    let answer = r.ok ? null : bankAnswer(r.error, bank.name);
    if (answer?.kind === 'look') {
      // The answer was lost: it may have been saved.
      const found = await getBankAccount(api);
      const typed = { bankName: bank.name, accountNumber };
      saved = found.ok && isSavedAs(found.value, typed) ? found.value : null;
      answer = saved === null ? NOT_CONFIRMED : null;
    }
    sending.current = false;
    setBusy(false);
    setSaid(answer);
    if (saved === null) return;
    qc.setQueryData(customerKeys.bankAccount(userId), saved);
    onSaved();
  };
  return {
    busy,
    said,
    save,
    clear: () => {
      setSaid(null);
    },
  };
}
