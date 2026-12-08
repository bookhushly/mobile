import { router } from 'expo-router';
import { useEffect } from 'react';
import { Linking } from 'react-native';

import { useAuth } from '@/features/auth/hooks/useAuth';
import { useSignOut } from '@/features/auth/hooks/useSignOut';
import { stake } from '@/features/customer/domain/leaving';
import { useMyBookings } from '@/features/customer/hooks/useMyBookings';
import { useTrips } from '@/features/customer/hooks/useTrips';
import { BeforeYouGoScreen } from '@/features/customer/screens/BeforeYouGoScreen';
import { openWeb } from '@/features/customer/ui/links';
import { HELP_URL } from '@/shared/config/store';

export { ScreenError as ErrorBoundary } from '@/shared/ui/ScreenError';

export default function BeforeYouGoRoute() {
  const state = useAuth((s) => s.state);
  const userId = state.status === 'signedIn' ? state.userId : '';
  const signOut = useSignOut();
  const { bookings } = useMyBookings(userId);
  const trips = useTrips(userId);

  useEffect(() => {
    // Signed out (here by a deep link, or after "Sign out on this phone"): nothing to delete.
    if (userId === '') router.replace('/');
  }, [userId]);

  if (userId === '') return null;
  return (
    <BeforeYouGoScreen
      stake={stake(bookings, trips.data)}
      onBack={() => {
        if (router.canGoBack()) router.back();
        else router.replace('/');
      }}
      onTurnOffNotifications={() => {
        void Linking.openSettings().catch(() => undefined);
      }}
      onSignOut={() => {
        signOut();
      }}
      onHelp={() => {
        openWeb(HELP_URL);
      }}
      onContinue={() => {
        router.push('/delete-account');
      }}
    />
  );
}
