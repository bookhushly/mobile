import { router } from 'expo-router';

import { useAuth } from '@/features/auth/hooks/useAuth';
import { WalletScreen } from '@/features/customer/screens/WalletScreen';
import { SignedOutTab } from '@/features/customer/ui/SignedOutTab';
import { walletLinks } from '@/features/customer/ui/wallet/walletLinks';

// The Wallet tab. `/wallet` stays the same page with Back, for a link from a booking or a
// notification; this one has its own path because two routes can't share one.
export default function BalanceRoute() {
  const state = useAuth((s) => s.state);
  if (state.status !== 'signedIn') return <SignedOutRoute />;
  return (
    <WalletScreen
      userId={state.userId}
      onAdd={() => {
        router.push('/wallet/add');
      }}
      {...walletLinks}
    />
  );
}

function SignedOutRoute() {
  return (
    <SignedOutTab
      tab="wallet"
      onSignIn={() => {
        router.push('/sign-in');
      }}
      onCreateAccount={() => {
        router.push('/sign-up');
      }}
      onBrowse={(category) => {
        router.push({ pathname: '/results', params: { category } });
      }}
    />
  );
}
