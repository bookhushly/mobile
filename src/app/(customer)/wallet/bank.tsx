import { router } from 'expo-router';

import { useAuth } from '@/features/auth/hooks/useAuth';
import { useSignOut } from '@/features/auth/hooks/useSignOut';
import { BankScreen } from '@/features/customer/screens/BankScreen';

export { ScreenError as ErrorBoundary } from '@/shared/ui/ScreenError';

export default function BankRoute() {
  const state = useAuth((s) => s.state);
  const signOut = useSignOut();
  return (
    <BankScreen
      userId={state.status === 'signedIn' ? state.userId : ''}
      onBack={() => {
        if (router.canGoBack()) router.back();
        else router.replace('/wallet');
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
