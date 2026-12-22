import {
  ChevronRight,
  ExternalLink,
  Heart,
  MessageCircle,
  Ticket,
  UserRound,
  type LucideIcon,
} from 'lucide-react-native';

import { openWeb } from '@/features/customer/ui/links';
import { CHAT_WITH_NORA, HELP_CENTRE } from '@/features/customer/ui/noraWords';
import { HELP_URL, PRIVACY_URL, TERMS_URL } from '@/shared/config/store';
import {
  Button,
  EmptyState,
  Header,
  Icon,
  ListRow,
  Screen,
  SectionHeader,
  Stack,
} from '@/shared/ui';

export type SignedOutTabName = 'saved' | 'bookings' | 'account';

type Props = {
  tab: SignedOutTabName;
  onSignIn: () => void;
  onCreateAccount: () => void;
  /** Account only: Chat with Nora, which asks this person to sign in first. */
  onChatWithNora?: () => void;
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
  account: {
    page: 'Account',
    icon: UserRound,
    title: 'Your account lives here',
    message: 'With an account you can book, keep your tickets and manage your details.',
  },
};

// Same links and config as AccountScreen's "Help" and "Legal" sections.
const HELP_LINKS: { title: string; url: string }[] = [{ title: HELP_CENTRE, url: HELP_URL }];
const LEGAL_LINKS: { title: string; url: string }[] = [
  { title: 'Terms', url: TERMS_URL },
  { title: 'Privacy', url: PRIVACY_URL },
];

function WebLink({ title, url }: { title: string; url: string }) {
  return (
    <ListRow
      title={title}
      accessibilityLabel={`${title}, opens bookhushly.com`}
      onPress={() => {
        openWeb(url);
      }}
      trailing={<Icon as={ExternalLink} size="sm" tone="textSecondary" />}
    />
  );
}

/** What Saved, Bookings and Account show to someone browsing without an account. */
export function SignedOutTab({ tab, onSignIn, onCreateAccount, onChatWithNora }: Props) {
  const { page, icon, title, message } = COPY[tab];
  return (
    // Every tab opens with its large title, as Explore does (Expedia's Trips and Account).
    <Screen scroll header={<Header title={page} />}>
      <EmptyState testID={`signed-out-${tab}`} icon={icon} title={title} message={message} />
      <Stack gap="s5" testID="signed-out-actions">
        <Button label="Create account" onPress={onCreateAccount} />
        <Button variant="secondary" label="Sign in" onPress={onSignIn} />
      </Stack>
      {tab === 'account' ? (
        <>
          <Stack gap="s2">
            <SectionHeader label="Help" />
            {onChatWithNora === undefined ? null : (
              <ListRow
                title={CHAT_WITH_NORA}
                leading={<Icon as={MessageCircle} size="md" />}
                onPress={onChatWithNora}
                trailing={<Icon as={ChevronRight} size="sm" tone="textSecondary" />}
                testID="signed-out-chat-with-nora"
              />
            )}
            {HELP_LINKS.map((l) => (
              <WebLink key={l.title} {...l} />
            ))}
          </Stack>
          <Stack gap="s2">
            <SectionHeader label="Legal" />
            {LEGAL_LINKS.map((l) => (
              <WebLink key={l.title} {...l} />
            ))}
          </Stack>
        </>
      ) : null}
    </Screen>
  );
}
