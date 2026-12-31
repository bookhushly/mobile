import { router } from 'expo-router';

import { useAuth } from '@/features/auth/hooks/useAuth';
import { useSignOut } from '@/features/auth/hooks/useSignOut';
import { AddScreen } from '@/features/customer/screens/AddScreen';
import { WalletScreen } from '@/features/customer/screens/WalletScreen';
import { walletLinks } from '@/features/customer/ui/wallet/walletLinks';

export { ScreenError as ErrorBoundary } from '@/shared/ui/ScreenError';

const back = () => {
  if (router.canGoBack()) router.back();
  else router.replace('/wallet');
};

export default function AddRoute() {
  const state = useAuth((s) => s.state);
  const signOut = useSignOut();
  const userId = state.status === 'signedIn' ? state.userId : '';
  return (
    <AddScreen
      userId={userId}
      onBack={back}
      onDone={back}
      onDetails={(entry) => {
        // In place of this page, so Back goes to the wallet and not to a finished payment.
        router.replace({ pathname: '/wallet/[entry]', params: { entry } });
      }}
      onOpenListing={(kind, id) => {
        router.push({ pathname: '/listing/[kind]/[id]', params: { kind, id } });
      }}
      onHelp={walletLinks.onHelp}
      // An expired session: signing out lands on the sign-in screen.
      onSignIn={() => {
        signOut();
      }}
      onAccount={walletLinks.onAccount}
      renderWallet={(about, onAdd) => (
        <WalletScreen userId={userId} about={about} onBack={back} onAdd={onAdd} {...walletLinks} />
      )}
    />
  );
}
