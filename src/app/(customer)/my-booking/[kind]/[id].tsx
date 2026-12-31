import { router, useLocalSearchParams } from 'expo-router';

import { useAuth } from '@/features/auth/hooks/useAuth';
import { bookingRefParams } from '@/features/customer/domain/routeParams';
import { BookingScreen } from '@/features/customer/screens/BookingScreen';
import { useFirstVisit } from '@/shared/platform/useFirstVisit';

export default function MyBookingRoute() {
  const params = useLocalSearchParams<{ kind: string; id: string; review?: string }>();
  const firstVisit = useFirstVisit();
  const state = useAuth((s) => s.state);
  const userId = state.status === 'signedIn' ? state.userId : '';
  const email = state.status === 'signedIn' ? state.email : '';
  return (
    <BookingScreen
      userId={userId}
      email={email}
      // Anything but a booking kind and a UUID is "isn't on your account", without a query.
      booking={bookingRefParams(params.kind, params.id)}
      openReview={params.review === '1' && firstVisit}
      onBack={() => {
        if (router.canGoBack()) router.back();
        else router.replace('/bookings');
      }}
      onShowTickets={(bookingId) => {
        router.push({ pathname: '/tickets/[bookingId]', params: { bookingId } });
      }}
      onShowCheckInCode={(bookingId) => {
        router.push({ pathname: '/check-in-code/[bookingId]', params: { bookingId } });
      }}
      onPay={(kind, bookingId) => {
        router.push({ pathname: '/pay/[kind]/[bookingId]', params: { kind, bookingId } });
      }}
      onBookAgain={(kind, listingId) => {
        router.push({ pathname: '/listing/[kind]/[id]', params: { kind, id: listingId } });
      }}
      onSeeWallet={() => {
        router.push('/wallet');
      }}
      onHelp={() => {
        router.push('/help/chat');
      }}
      onTransferred={() => {
        // Spec E7: the booking is no longer this user's; Bookings says where the tickets went.
        router.dismissTo('/bookings');
      }}
    />
  );
}
