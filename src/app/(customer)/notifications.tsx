import { router } from 'expo-router';

import { useAuth } from '@/features/auth/hooks/useAuth';
import { NotificationsScreen } from '@/features/customer/screens/NotificationsScreen';

export default function NotificationsRoute() {
  const state = useAuth((s) => s.state);
  const userId = state.status === 'signedIn' ? state.userId : '';
  return (
    <NotificationsScreen
      userId={userId}
      onBack={() => {
        if (router.canGoBack()) router.back();
        else router.replace('/bookings');
      }}
      onOpenBooking={(kind, id, review) => {
        router.push({
          pathname: '/my-booking/[kind]/[id]',
          params: { kind, id, ...(review ? { review: '1' } : {}) },
        });
      }}
      onOpenTab={(tab) => {
        router.navigate(`/${tab}`);
      }}
      onOpenShare={(share) => {
        router.navigate({ pathname: '/bookings', params: { share } });
      }}
      onOpenSupport={(conversation) => {
        router.push(
          conversation === null
            ? '/help/chat'
            : { pathname: '/help/chat', params: { conversation } },
        );
      }}
      onOpenWallet={(page) => {
        router.push(page === 'bank' ? '/wallet/bank' : '/wallet');
      }}
      onOpenListing={(kind, id) => {
        router.push({ pathname: '/listing/[kind]/[id]', params: { kind, id } });
      }}
    />
  );
}
