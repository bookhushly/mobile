import { router, useLocalSearchParams } from 'expo-router';

import { useAuth } from '@/features/auth/hooks/useAuth';
import { bookingIdParam } from '@/features/customer/domain/routeParams';
import { LogisticsRequestScreen } from '@/features/customer/screens/LogisticsRequestScreen';

// `/logistics/{id}`. "Choose and pay" asks for checkout in memory (usePayOnOpen), never by a link.
export default function LogisticsRequestRoute() {
  const params = useLocalSearchParams<{ id: string }>();
  const state = useAuth((s) => s.state);
  const id = bookingIdParam(params.id) ?? '';
  return (
    <LogisticsRequestScreen
      // One payment's state never shows on another: a link can reuse an open page.
      key={id}
      userId={state.status === 'signedIn' ? state.userId : ''}
      id={id}
      onBack={() => {
        if (router.canGoBack()) router.back();
        else router.replace('/bookings');
      }}
      onAddMoney={() => {
        router.push({ pathname: '/wallet/add', params: { for: `logistics:${id}` } });
      }}
      onSeeQuotes={() => {
        router.push({ pathname: '/logistics/[id]/quotes', params: { id } });
      }}
      onAskAgain={() => {
        router.replace('/logistics/new');
      }}
    />
  );
}
