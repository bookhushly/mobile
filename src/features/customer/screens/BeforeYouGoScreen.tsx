import {
  ArrowLeft,
  BellOff,
  CalendarCheck,
  CircleHelp,
  ExternalLink,
  LogOut,
  Map,
} from 'lucide-react-native';
import { View } from 'react-native';

import type { Stake } from '@/features/customer/domain/leaving';
import { space } from '@/shared/theme';
import {
  Button,
  Header,
  Icon,
  IconButton,
  ListRow,
  Screen,
  SectionHeader,
  Stack,
  Text,
} from '@/shared/ui';

type Props = {
  /** null while loading or when it couldn't be read: the list is left out, never a guessed 0. */
  stake: Stake | null;
  onBack: () => void;
  onTurnOffNotifications: () => void;
  onSignOut: () => void;
  onHelp: () => void;
  onContinue: () => void;
};

// One honest step between Privacy and data and the confirmation (owner decision 2026-12-08): what
// would be lost, and the smaller things people often want instead. Keeping is the main button;
// going on is a full, plainly labelled button too. No guilt, no countdown, asked once.
export function BeforeYouGoScreen({
  stake,
  onBack,
  onTurnOffNotifications,
  onSignOut,
  onHelp,
  onContinue,
}: Props) {
  const losing = stake !== null && (stake.bookings > 0 || stake.trips > 0);
  return (
    <Screen
      scroll
      header={
        <Header
          title="Before you go"
          left={<IconButton icon={ArrowLeft} accessibilityLabel="Back" onPress={onBack} />}
        />
      }
      footer={
        <View style={{ gap: space.s3 }}>
          <Button label="Keep my account" onPress={onBack} testID="leaving-keep" />
          <Button
            variant="secondary"
            label="Continue to delete"
            onPress={onContinue}
            testID="leaving-continue"
          />
        </View>
      }
    >
      <Text>
        Deleting your account removes your name, email, phone and saved items, and it can’t be
        undone.
      </Text>
      {losing ? (
        <Stack gap="s1">
          <SectionHeader label="You’d lose access to" />
          {stake.bookings > 0 ? (
            <ListRow
              title="Upcoming bookings"
              leading={<Icon as={CalendarCheck} size="md" />}
              trailing={
                <Text variant="label" tabular>
                  {String(stake.bookings)}
                </Text>
              }
              accessibilityLabel={`Upcoming bookings: ${String(stake.bookings)}`}
              testID="leaving-bookings"
            />
          ) : null}
          {stake.trips > 0 ? (
            <ListRow
              title="Trips you’re planning"
              leading={<Icon as={Map} size="md" />}
              trailing={
                <Text variant="label" tabular>
                  {String(stake.trips)}
                </Text>
              }
              accessibilityLabel={`Trips you’re planning: ${String(stake.trips)}`}
              testID="leaving-trips"
            />
          ) : null}
        </Stack>
      ) : null}
      <Stack gap="s1">
        <SectionHeader label="If you only want a break" />
        <ListRow
          title="Turn off notifications"
          leading={<Icon as={BellOff} size="md" />}
          onPress={onTurnOffNotifications}
          trailing={<Icon as={ExternalLink} size="sm" tone="textSecondary" />}
          accessibilityLabel="Turn off notifications, opens your phone’s settings"
        />
        <ListRow
          title="Sign out on this phone"
          subtitle="Your bookings stay safe for when you’re back"
          leading={<Icon as={LogOut} size="md" />}
          onPress={onSignOut}
        />
        <ListRow
          title="Tell us what went wrong"
          leading={<Icon as={CircleHelp} size="md" />}
          onPress={onHelp}
          trailing={<Icon as={ExternalLink} size="sm" tone="textSecondary" />}
          accessibilityLabel="Tell us what went wrong, opens bookhushly.com"
        />
      </Stack>
    </Screen>
  );
}
