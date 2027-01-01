import { router } from 'expo-router';

import { useAuth } from '@/features/auth/hooks/useAuth';
import { useSignOut } from '@/features/auth/hooks/useSignOut';
import { useSignInPrompt } from '@/features/customer/hooks/useSignInPrompt';
import { AccountScreen } from '@/features/customer/screens/AccountScreen';
import { SignedOutAccount } from '@/features/customer/ui/SignedOutAccount';
import { useModeSwitcher } from '@/features/mode/hooks/useModeSwitcher';
import { ModeSwitcher } from '@/features/mode/screens/ModeSwitcher';

export default function AccountRoute() {
  const state = useAuth((s) => s.state);
  if (state.status !== 'signedIn') return <SignedOutRoute />;
  return <SignedInAccount userId={state.userId} email={state.email} />;
}

function SignedOutRoute() {
  return (
    <SignedOutAccount
      onSignIn={() => {
        router.push('/sign-in');
      }}
      onCreateAccount={() => {
        router.push('/sign-up');
      }}
      onChatWithNora={() => {
        useSignInPrompt.getState().ask('help');
      }}
      onHelp={() => {
        router.push('/help');
      }}
      onLegal={(doc) => {
        router.push({ pathname: '/legal/[doc]', params: { doc } });
      }}
    />
  );
}

function SignedInAccount({ userId, email }: { userId: string; email: string }) {
  const signOut = useSignOut();
  const { modes, choose } = useModeSwitcher(userId);
  return (
    <AccountScreen
      userId={userId}
      email={email}
      modeSwitcher={<ModeSwitcher modes={modes} current="customer" onChoose={choose} />}
      onSignOut={() => {
        signOut();
      }}
      onPrivacy={() => {
        router.push('/privacy-data');
      }}
      onChatWithNora={() => {
        router.push('/help/chat');
      }}
      onHelp={() => {
        router.push('/help');
      }}
      onTerms={() => {
        router.push('/legal/terms');
      }}
      onEditProfile={() => {
        router.push('/edit-profile');
      }}
      onWallet={() => {
        router.navigate('/balance');
      }}
      onOpenBooking={(kind, id) => {
        router.push({ pathname: '/my-booking/[kind]/[id]', params: { kind, id } });
      }}
      onOpenListing={(kind, id) => {
        router.push({ pathname: '/listing/[kind]/[id]', params: { kind, id } });
      }}
      onSeeBookings={() => {
        router.navigate('/bookings');
      }}
      onSeeSaved={() => {
        router.navigate('/saved');
      }}
    />
  );
}
