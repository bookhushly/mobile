import { router } from 'expo-router';

import type { Category } from '@/features/customer/domain/discover';

/** Where the Wallet page leads. It is shown on two routes: `/wallet`, and while adding money. */
export const walletLinks = {
  onWithdraw: () => {
    router.push('/wallet/withdraw');
  },
  onBank: () => {
    router.push('/wallet/bank');
  },
  onHelp: () => {
    router.push('/help/chat');
  },
  onOpenEntry: (entry: string) => {
    router.push({ pathname: '/wallet/[entry]', params: { entry } });
  },
  onBrowse: (category: Category) => {
    router.push({ pathname: '/results', params: { category } });
  },
  onAccount: () => {
    router.navigate('/account');
  },
};
