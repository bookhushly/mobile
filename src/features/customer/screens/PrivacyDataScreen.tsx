import {
  ArrowLeft,
  Bell,
  ChevronRight,
  ExternalLink,
  ShieldCheck,
  UserX,
} from 'lucide-react-native';

import { openWeb } from '@/features/customer/ui/links';
import { AI_PROVIDER_NOTE } from '@/features/customer/ui/noraWords';
import { PRIVACY_URL } from '@/shared/config/store';
import { Header, Icon, IconButton, ListRow, Screen, SectionHeader, Stack, Text } from '@/shared/ui';

type Props = {
  onBack: () => void;
  onNotificationSettings: () => void;
  onDeleteAccount: () => void;
};

// Account › Privacy and data (owner decision 2026-12-08): where deleting the account lives, one
// level below the Account tab rather than beside Sign out. It stays plainly findable, as Apple
// (5.1.1(v)) and Google Play require: the last row, named for what it does.
export function PrivacyDataScreen({ onBack, onNotificationSettings, onDeleteAccount }: Props) {
  return (
    <Screen
      scroll
      header={
        <Header
          title="Privacy and data"
          left={<IconButton icon={ArrowLeft} accessibilityLabel="Back" onPress={onBack} />}
        />
      }
    >
      <Stack gap="s1">
        <SectionHeader label="Your privacy" />
        <ListRow
          title="Privacy policy"
          leading={<Icon as={ShieldCheck} size="md" />}
          accessibilityLabel="Privacy policy, opens bookhushly.com"
          onPress={() => {
            openWeb(PRIVACY_URL);
          }}
          trailing={<Icon as={ExternalLink} size="sm" tone="textSecondary" />}
        />
        <ListRow
          title="Notifications"
          subtitle="Choose what this phone shows you"
          leading={<Icon as={Bell} size="md" />}
          accessibilityLabel="Notifications, opens your phone’s settings"
          onPress={onNotificationSettings}
          trailing={<Icon as={ExternalLink} size="sm" tone="textSecondary" />}
        />
        <Text variant="bodySm" tone="textSecondary">
          {AI_PROVIDER_NOTE}
        </Text>
      </Stack>
      <Stack gap="s1">
        <SectionHeader label="Your account" />
        <ListRow
          title="Delete account"
          subtitle="Remove your account and personal details"
          leading={<Icon as={UserX} size="md" />}
          onPress={onDeleteAccount}
          trailing={<Icon as={ChevronRight} size="sm" tone="textSecondary" />}
          testID="privacy-delete-account"
        />
      </Stack>
      <Text variant="bodySm" tone="textSecondary">
        Booking and payment records are kept, anonymised, because the law requires them.
      </Text>
    </Screen>
  );
}
