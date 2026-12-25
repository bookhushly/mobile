import { Redirect, router } from 'expo-router';

import { useAuth } from '@/features/auth/hooks/useAuth';
import { useSignOut } from '@/features/auth/hooks/useSignOut';
import { EditProfileScreen } from '@/features/customer/screens/EditProfileScreen';

export { ScreenError as ErrorBoundary } from '@/shared/ui/ScreenError';

export default function EditProfileRoute() {
  const state = useAuth((s) => s.state);
  const signOut = useSignOut();
  const done = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/account');
  };
  // Signed out (browsing, a deep link, or the session just ended): there is no profile to edit,
  // so land on Account, which offers sign-in.
  if (state.status !== 'signedIn') return <Redirect href="/account" />;
  return (
    <EditProfileScreen
      userId={state.userId}
      onDone={done}
      onSignIn={() => {
        signOut();
      }}
    />
  );
}
