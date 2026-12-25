import { Image } from 'expo-image';
import {
  Bell,
  ChevronRight,
  CircleHelp,
  ExternalLink,
  FileText,
  Heart,
  MessageCircle,
  ShieldCheck,
  Ticket,
  type LucideIcon,
} from 'lucide-react-native';
import { View } from 'react-native';

import { AccountCover, COVER_RISE } from '@/features/customer/ui/AccountCover';
import { openWeb } from '@/features/customer/ui/links';
import { CHAT_WITH_NORA, HELP_CENTRE } from '@/features/customer/ui/noraWords';
import { HELP_URL, PRIVACY_URL, TERMS_URL } from '@/shared/config/store';
import { color, elevation, radius, space } from '@/shared/theme';
import { Button, Icon, ListRow, Screen, SectionHeader, Stack, Text } from '@/shared/ui';

const SMALL = 80;
const BIG = 104;
const RING = 4;
const OVERLAP = space.s7;

const PHOTOS = {
  apartment: require('../../../../assets/images/auth/apartment.webp') as number,
  event: require('../../../../assets/images/auth/event.webp') as number,
  hotel: require('../../../../assets/images/auth/hotel.webp') as number,
};

const BENEFITS: { icon: LucideIcon; title: string; line: string }[] = [
  {
    icon: Ticket,
    title: 'Your tickets on your phone',
    line: 'Shown at the gate, even with no signal',
  },
  { icon: Heart, title: 'Save places for later', line: 'Hotels, apartments and events in one list' },
  {
    icon: Bell,
    title: 'Know what’s next',
    line: 'Reminders before you check in or the doors open',
  },
];

type Props = {
  onSignIn: () => void;
  onCreateAccount: () => void;
  /** Asks this person to sign in first. */
  onChatWithNora: () => void;
};

function Photo({ source, size, z }: { source: number; size: number; z: number }) {
  return (
    <View
      style={{
        zIndex: z,
        borderRadius: radius.rFull,
        borderWidth: RING,
        borderColor: color.surface,
        backgroundColor: color.surface,
        ...elevation.e3,
      }}
    >
      <Image
        source={source}
        contentFit="cover"
        accessible={false}
        style={{ width: size, height: size, borderRadius: radius.rFull }}
      />
    </View>
  );
}

function WebLink({ title, url, icon }: { title: string; url: string; icon: LucideIcon }) {
  return (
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
}

// Owner, 2026-12-25 (O3): the same shape as the signed-in Account. The cover, then a stay, an
// event and an apartment where their picture would be, a welcome, and the two buttons where Edit
// profile sits; what an account gives, then Help and Legal as signed in.
export function SignedOutAccount({ onSignIn, onCreateAccount, onChatWithNora }: Props) {
  return (
    <Screen scroll overlayHeader>
      <AccountCover image={null} nextLine={null} />
      <View
        testID="signed-out-account"
        style={{ marginTop: -(COVER_RISE + space.s5), alignItems: 'center', gap: space.s3 }}
      >
        <View
          accessible
          accessibilityRole="image"
          accessibilityLabel="A stay, an event and an apartment"
          style={{ flexDirection: 'row', alignItems: 'center' }}
        >
          <View style={{ marginRight: -OVERLAP, zIndex: 1 }}>
            <Photo source={PHOTOS.apartment} size={SMALL} z={1} />
          </View>
          <Photo source={PHOTOS.event} size={BIG} z={2} />
          <View style={{ marginLeft: -OVERLAP, zIndex: 1 }}>
            <Photo source={PHOTOS.hotel} size={SMALL} z={1} />
          </View>
        </View>
        <Stack gap="s2" style={{ alignItems: 'center', marginTop: space.s3 }}>
          <Text variant="titleLg" align="center" accessibilityRole="header">
            Welcome to Bookhushly
          </Text>
          <Text variant="bodySm" tone="textSecondary" align="center">
            Sign in or create an account to book and keep your tickets
          </Text>
        </Stack>
        <Stack gap="s5" style={{ alignSelf: 'stretch', marginTop: space.s5 }} testID="signed-out-actions">
          <Button label="Create account" onPress={onCreateAccount} />
          <Button variant="tonal" label="Sign in" onPress={onSignIn} />
        </Stack>
      </View>
      <Stack gap="s5">
        <SectionHeader label="With an account" />
        {BENEFITS.map((b) => (
          <View
            key={b.title}
            accessible
            accessibilityLabel={`${b.title}. ${b.line}`}
            style={{ flexDirection: 'row', gap: space.s5, alignItems: 'flex-start' }}
          >
            {/* A bare ink icon level with the title's line (DESIGN_SYSTEM §6): no disc. */}
            <View style={{ height: space.s7, justifyContent: 'center' }}>
              <Icon as={b.icon} size="md" />
            </View>
            <View style={{ flex: 1 }}>
              <Text variant="bodyStrong">{b.title}</Text>
              <Text variant="bodySm" tone="textSecondary">
                {b.line}
              </Text>
            </View>
          </View>
        ))}
      </Stack>
      <Stack gap="s2">
        <SectionHeader label="Help" />
        <ListRow
          title={CHAT_WITH_NORA}
          subtitle="Answers in seconds, any time"
          leading={<Icon as={MessageCircle} size="md" />}
          onPress={onChatWithNora}
          trailing={<Icon as={ChevronRight} size="sm" tone="textSecondary" />}
          testID="signed-out-chat-with-nora"
        />
        <WebLink title={HELP_CENTRE} url={HELP_URL} icon={CircleHelp} />
      </Stack>
      <Stack gap="s2">
        <SectionHeader label="Legal" />
        <WebLink title="Terms" url={TERMS_URL} icon={FileText} />
        <WebLink title="Privacy policy" url={PRIVACY_URL} icon={ShieldCheck} />
      </Stack>
    </Screen>
  );
}
