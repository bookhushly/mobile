import { router } from 'expo-router';

import { useAuth } from '@/features/auth/hooks/useAuth';
import { WalletScreen } from '@/features/customer/screens/WalletScreen';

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
      onWithdraw={() => {
        router.push('/wallet/withdraw');
      }}
      onBank={() => {
        router.push('/wallet/bank');
      }}
      onHelp={() => {
        router.push('/help/chat');
      }}
      onOpenEntry={(entry) => {
        router.push({ pathname: '/wallet/[entry]', params: { entry } });
      }}
      onBrowse={(category) => {
        router.push({ pathname: '/results', params: { category } });
      }}
      onAccount={() => {
        router.navigate('/account');
      }}
    />
  );
}
