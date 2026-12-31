import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';

import { getBankAccount, withdrawOptions } from '@/features/customer/api/balanceApi';
import { customerKeys } from '@/features/customer/hooks/customerKeys';
import { moneyQuery, read } from '@/features/customer/hooks/useBalance';
import { useFocusRefetch } from '@/features/customer/hooks/useFocusRefetch';
import { api } from '@/shared/api/instance';

/** What can go out now, and the account it would go to. For Withdraw and My bank. */
export function useWithdrawOptions(userId: string, isFocused: boolean) {
  const qc = useQueryClient();
  const enabled = userId !== '';
  const options = useQuery({
    ...moneyQuery,
    queryKey: customerKeys.withdrawOptions(userId),
    queryFn: () => read(withdrawOptions(api)),
    enabled,
  });
  const account = useQuery({
    ...moneyQuery,
    queryKey: customerKeys.bankAccount(userId),
    queryFn: () => read(getBankAccount(api)),
    enabled,
  });
  const refetches = [options.refetch, account.refetch];
  useFocusRefetch(isFocused && enabled, {
    isStale: options.isStale || account.isStale,
    refetch: () => Promise.all(refetches.map((again) => again())),
  });
  /** Everything about their money is read again. */
  const refresh = useCallback(() => {
    void qc.invalidateQueries({ queryKey: customerKeys.money(userId) });
  }, [qc, userId]);
  return { options, account, refresh };
}
