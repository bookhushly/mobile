import { Heart, Ticket, type LucideIcon } from 'lucide-react-native';

import { Button, EmptyState, Header, Screen, Stack } from '@/shared/ui';

/** Account has its own signed-out page (SignedOutAccount). */
export type SignedOutTabName = 'saved' | 'bookings';

type Props = {
  tab: SignedOutTabName;
  onSignIn: () => void;
  onCreateAccount: () => void;
};

const COPY: Record<
  SignedOutTabName,
  { page: string; icon: LucideIcon; title: string; message: string }
> = {
  saved: {
    page: 'Saved',
    icon: Heart,
    title: 'Your saved places live here',
    message: 'Saved places and events are kept in your account. Sign in to see them.',
  },
  bookings: {
    page: 'Bookings',
    icon: Ticket,
    title: 'Your bookings live here',
    message: 'Booked on the website? Sign in with the same email and we’ll help you add them.',
  },
};

/** What Saved and Bookings show to someone browsing without an account. */
export function SignedOutTab({ tab, onSignIn, onCreateAccount }: Props) {
  const { page, icon, title, message } = COPY[tab];
  return (
    // Every tab opens with its large title, as Explore does (Expedia's Trips and Account).
    <Screen scroll header={<Header title={page} />}>
      <EmptyState testID={`signed-out-${tab}`} icon={icon} title={title} message={message} />
      <Stack gap="s5" testID="signed-out-actions">
        <Button label="Create account" onPress={onCreateAccount} />
        <Button variant="secondary" label="Sign in" onPress={onSignIn} />
      </Stack>
    </Screen>
  );
}
