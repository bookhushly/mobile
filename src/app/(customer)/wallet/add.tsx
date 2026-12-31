import { router, useLocalSearchParams, type Href } from 'expo-router';

import { useAuth } from '@/features/auth/hooks/useAuth';
import { useSignOut } from '@/features/auth/hooks/useSignOut';
import { readFor, type PayFor } from '@/features/customer/domain/checkout/walletChoice';
import { payTopup, useShortBy } from '@/features/customer/hooks/payTopup';
import { AddScreen } from '@/features/customer/screens/AddScreen';
import { WalletScreen } from '@/features/customer/screens/WalletScreen';
import { walletLinks } from '@/features/customer/ui/wallet/walletLinks';

export { ScreenError as ErrorBoundary } from '@/shared/ui/ScreenError';

/** Where they pay for it. */
function payHref({ type, id }: PayFor): Href {
  switch (type) {
    case 'hotel':
    case 'apartment':
    case 'event':
      return { pathname: '/pay/[kind]/[bookingId]', params: { kind: type, bookingId: id } };
    case 'car_rental':
      return { pathname: '/car-rental/[id]', params: { id } };
    case 'logistics':
      return { pathname: '/logistics/[id]', params: { id } };
    case 'security':
      return { pathname: '/security/[id]', params: { id } };
  }
}

// `/wallet/add[?for=hotel:<id>]`. How much the booking is short by is kept in memory, never in the
// link. Without it the page is the usual one.
export default function AddRoute() {
  const params = useLocalSearchParams<{ for?: string }>();
  const pay = readFor(params.for);
  const state = useAuth((s) => s.state);
  const signOut = useSignOut();
  const userId = state.status === 'signedIn' ? state.userId : '';
  const short = useShortBy(userId, pay);
  const back = () => {
    if (router.canGoBack()) router.back();
    else router.replace(pay === null ? '/wallet' : payHref(pay));
  };
  return (
    <AddScreen
      userId={userId}
      payFor={
        pay === null
          ? null
          : {
              short,
              onCredited: (amount) => {
                payTopup.credit(userId, pay, amount);
                back();
              },
            }
      }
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
