import { router, useLocalSearchParams } from 'expo-router';

import { useAuth } from '@/features/auth/hooks/useAuth';
import { BookingsScreen } from '@/features/customer/screens/BookingsScreen';
import { SignedOutTab } from '@/features/customer/ui/SignedOutTab';
import { isUuid } from '@/shared/push/pushTarget';

export default function BookingsRoute() {
  const state = useAuth((s) => s.state);
  if (state.status !== 'signedIn') return <SignedOutRoute />;
  return <SignedInBookings userId={state.userId} email={state.email} />;
}

function SignedOutRoute() {
  return (
    <SignedOutTab
      tab="bookings"
      onSignIn={() => {
        router.push('/sign-in');
      }}
      onCreateAccount={() => {
        router.push('/sign-up');
      }}
      onBrowse={(category) => {
        router.push({ pathname: '/results', params: { category } });
      }}
    />
  );
}

function SignedInBookings({ userId, email }: { userId: string; email: string }) {
  // `share`: the ticket request a push or notification opened. Untrusted: a UUID or nothing.
  const { share } = useLocalSearchParams<{ share?: string }>();
  return (
    <BookingsScreen
      highlightShareId={typeof share === 'string' && isUuid(share) ? share : null}
      userId={userId}
      email={email}
      onOpenBooking={(kind, id) => {
        router.push({ pathname: '/my-booking/[kind]/[id]', params: { kind, id } });
      }}
      onShowTickets={(bookingId) => {
        router.push({ pathname: '/tickets/[bookingId]', params: { bookingId } });
      }}
      onShowCheckInCode={(bookingId) => {
        router.push({ pathname: '/check-in-code/[bookingId]', params: { bookingId } });
      }}
      onOpenNotifications={() => {
        router.push('/notifications');
      }}
      onOpenCarRequest={(id) => {
        router.push({ pathname: '/car-rental/[id]', params: { id } });
      }}
      onOpenLogisticsRequest={(id) => {
        router.push({ pathname: '/logistics/[id]', params: { id } });
      }}
      onOpenSecurityRequest={(id) => {
        router.push({ pathname: '/security/[id]', params: { id } });
      }}
      onBrowse={() => {
        router.navigate('/explore');
      }}
      onBrowseCategory={(category) => {
        router.push({ pathname: '/results', params: { category } });
      }}
      onChatWithNora={() => {
        router.push('/help/chat');
      }}
      onHelp={() => {
        router.push('/help');
      }}
      onOpenTrips={() => {
        router.push('/trips');
      }}
    />
  );
}
