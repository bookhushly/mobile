import { router } from 'expo-router';

import { useAuth } from '@/features/auth/hooks/useAuth';
import { WalletScreen } from '@/features/customer/screens/WalletScreen';
import { walletLinks } from '@/features/customer/ui/wallet/walletLinks';

export { ScreenError as ErrorBoundary } from '@/shared/ui/ScreenError';

export default function WalletRoute() {
  const state = useAuth((s) => s.state);
  return (
    <WalletScreen
      userId={state.status === 'signedIn' ? state.userId : ''}
      onBack={() => {
        if (router.canGoBack()) router.back();
        else router.replace('/account');
      }}
      onAdd={() => {
        router.push('/wallet/add');
      }}
      {...walletLinks}
    />
  );
}
