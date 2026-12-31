import { router, useLocalSearchParams } from 'expo-router';

import { useAuth } from '@/features/auth/hooks/useAuth';
import { WalletEntryScreen } from '@/features/customer/screens/WalletEntryScreen';

export { ScreenError as ErrorBoundary } from '@/shared/ui/ScreenError';

/** "refund:<id>". Anything else in a link is never sent to our server. */
const ENTRY_ID = /^[\w:-]+$/;

export default function WalletEntryRoute() {
  const { entry } = useLocalSearchParams<{ entry: string }>();
  const state = useAuth((s) => s.state);
  return (
    <WalletEntryScreen
      userId={state.status === 'signedIn' ? state.userId : ''}
      id={typeof entry === 'string' && ENTRY_ID.test(entry) ? entry : ''}
      onBack={() => {
        if (router.canGoBack()) router.back();
        else router.replace('/wallet');
      }}
      onOpenBooking={({ type, id }) => {
        switch (type) {
          case 'hotel':
          case 'apartment':
          case 'event':
            router.push({ pathname: '/my-booking/[kind]/[id]', params: { kind: type, id } });
            return;
          case 'car_rental':
            router.push({ pathname: '/car-rental/[id]', params: { id } });
            return;
          case 'logistics':
            router.push({ pathname: '/logistics/[id]', params: { id } });
            return;
          case 'security':
            router.push({ pathname: '/security/[id]', params: { id } });
        }
      }}
      onHelp={() => {
        router.push('/help/chat');
      }}
    />
  );
}
