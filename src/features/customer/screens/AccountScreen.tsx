import {
  ChevronRight,
  CircleHelp,
  ExternalLink,
  FileText,
  MessageCircle,
  ShieldCheck,
  type LucideIcon,
} from 'lucide-react-native';
import { useState, type ReactNode } from 'react';

import { useProfile, useSaveProfile } from '@/features/customer/hooks/useProfile';
import {
  ProfileFieldSheet,
  type ProfileField,
} from '@/features/customer/screens/ProfileFieldSheet';
import { useAvatar } from '@/features/customer/hooks/useAvatar';
import { AvatarSheet } from '@/features/customer/ui/AvatarSheet';
import { initials } from '@/features/customer/ui/initials';
import { CHAT_WITH_NORA, HELP_CENTRE } from '@/features/customer/ui/noraWords';
import { openWeb } from '@/features/customer/ui/links';
import { ProfileCard } from '@/features/customer/ui/ProfileCard';
import { APP_VERSION } from '@/shared/api/instance';
import { HELP_URL, TERMS_URL } from '@/shared/config/store';
import { formatNigerianPhone } from '@/shared/lib/phone';
import {
  Button,
  ErrorState,
  Header,
  Icon,
  ListRow,
  Screen,
  SectionHeader,
  SkeletonRows,
  Stack,
  Text,
} from '@/shared/ui';

const ADD = 'Not provided';

type Props = {
  userId: string;
  email: string;
  /** The mode switcher (renders nothing when the user has one mode). */
  modeSwitcher?: ReactNode;
  onSignOut: () => void;
  /** Privacy and data: the privacy policy, notifications, and deleting the account. */
  onPrivacy: () => void;
  /** Opens the Nora support chat. */
  onChatWithNora: () => void;
};

// Spec C14; Mobbin §6.
export function AccountScreen({
  userId,
  email,
  modeSwitcher,
  onSignOut,
  onPrivacy,
  onChatWithNora,
}: Props) {
  const { profile, loading, refetch } = useProfile(userId);
  const { save, saving } = useSaveProfile(userId);
  // The field stays set while the sheet slides away; `opened` keys a fresh draft per open.
  const [field, setField] = useState<ProfileField | null>(null);
  const [opened, setOpened] = useState(0);
  const [sheetOpen, setSheetOpen] = useState(false);
  const { avatar, choose } = useAvatar(userId);
  const [picking, setPicking] = useState(false);

  const edit = (f: ProfileField) => {
    setField(f);
    setOpened((n) => n + 1);
    setSheetOpen(true);
  };
  const name = profile?.name ?? '';
  const shown = profile?.email ?? email;

  let details: ReactNode;
  if (profile !== null) {
    const rows: { f: ProfileField; title: string; value: string | null }[] = [
      { f: 'name', title: 'Name', value: profile.name === '' ? null : profile.name },
      {
        f: 'phone',
        title: 'Phone',
        value: profile.phone === null ? null : formatNigerianPhone(profile.phone),
      },
      { f: 'state', title: 'State', value: profile.state },
      { f: 'address', title: 'Address', value: profile.address },
    ];
    details = rows.map((r) => (
      <ListRow
        key={r.f}
        title={r.title}
        subtitle={r.value ?? ADD}
        accessibilityLabel={`${r.title}, ${r.value ?? 'not set'}, ${r.value === null ? 'add' : 'edit'}`}
        onPress={() => {
          edit(r.f);
        }}
        // Airbnb's "Personal info": the value under its name and an underlined Edit or Add.
        trailing={
          <Text variant="label" tone="linkText" style={{ textDecorationLine: 'underline' }}>
            {r.value === null ? 'Add' : 'Edit'}
          </Text>
        }
      />
    ));
  } else if (loading) {
    details = <SkeletonRows count={4} />;
  } else {
    details = (
      <ErrorState
        title="Couldn’t load your details"
        message="Check your connection and try again."
        onRetry={() => {
          void refetch();
        }}
      />
    );
  }

  const link = (title: string, url: string, icon: LucideIcon) => (
    <ListRow
      title={title}
      leading={<Icon as={icon} size="md" />}
      accessibilityLabel={`${title}, opens bookhushly.com`}
      onPress={() => {
        openWeb(url);
      }}
      trailing={<Icon as={ExternalLink} size="sm" tone="textSecondary" />}
    />
  );

  return (
    <Screen scroll header={<Header title="Account" />}>
      <ProfileCard
        name={name}
        email={shown}
        avatar={avatar}
        onChangePicture={() => {
          setPicking(true);
        }}
      />
      {modeSwitcher}
      <Stack gap="s2">
        <SectionHeader label="Your details" />
        {details}
      </Stack>
      <Stack gap="s2">
        <SectionHeader label="Help" />
        <ListRow
          title={CHAT_WITH_NORA}
          leading={<Icon as={MessageCircle} size="md" />}
          onPress={onChatWithNora}
          trailing={<Icon as={ChevronRight} size="sm" tone="textSecondary" />}
          testID="account-chat-with-nora"
        />
        {link(HELP_CENTRE, HELP_URL, CircleHelp)}
      </Stack>
      <Stack gap="s2">
        <SectionHeader label="Legal" />
        {link('Terms', TERMS_URL, FileText)}
        <ListRow
          title="Privacy and data"
          leading={<Icon as={ShieldCheck} size="md" />}
          onPress={onPrivacy}
          trailing={<Icon as={ChevronRight} size="sm" tone="textSecondary" />}
          testID="account-privacy"
        />
      </Stack>
      <Stack gap="s3">
        <Button variant="secondary" label="Sign out" onPress={onSignOut} />
        <Text variant="caption" tone="textSecondary" align="center">
          {`Version ${APP_VERSION}`}
        </Text>
      </Stack>
      <AvatarSheet
        visible={picking}
        avatar={avatar}
        initials={initials(name, shown)}
        onPick={(next) => {
          choose(next);
          setPicking(false);
        }}
        onTone={choose}
        onClose={() => {
          setPicking(false);
        }}
      />
      {field !== null && profile !== null ? (
        <ProfileFieldSheet
          key={opened}
          field={field}
          profile={profile}
          visible={sheetOpen}
          saving={saving}
          onClose={() => {
            setSheetOpen(false);
          }}
          onSave={save}
          onSignIn={() => {
            setSheetOpen(false);
            onSignOut();
          }}
        />
      ) : null}
    </Screen>
  );
}
