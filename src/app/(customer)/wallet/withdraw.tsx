import { router } from 'expo-router';

import { useAuth } from '@/features/auth/hooks/useAuth';
import { useSignOut } from '@/features/auth/hooks/useSignOut';
import { WithdrawScreen } from '@/features/customer/screens/WithdrawScreen';

export { ScreenError as ErrorBoundary } from '@/shared/ui/ScreenError';

const back = () => {
  if (router.canGoBack()) router.back();
  else router.replace('/wallet');
};

export default function WithdrawRoute() {
  const state = useAuth((s) => s.state);
  const signOut = useSignOut();
  return (
    <WithdrawScreen
      userId={state.status === 'signedIn' ? state.userId : ''}
      onBack={back}
      onDone={back}
      onDetails={(entry) => {
        // In place of this page, so Back goes to the wallet and not to a finished withdrawal.
        router.replace({ pathname: '/wallet/[entry]', params: { entry } });
      }}
      onBank={() => {
        router.push('/wallet/bank');
      }}
      onHelp={() => {
        router.push('/help/chat');
      }}
      // An expired session: signing out lands on the sign-in screen.
      onSignIn={() => {
        signOut();
      }}
    />
  );
}
