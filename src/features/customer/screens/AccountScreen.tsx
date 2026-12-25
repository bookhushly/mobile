import {
  ChevronRight,
  CircleHelp,
  ExternalLink,
  FileText,
  LogOut,
  MessageCircle,
  ShieldCheck,
  type LucideIcon,
} from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { View } from 'react-native';

import type { SavedItem } from '@/features/customer/api/savedDb';
import { journey as journeyOf } from '@/features/customer/domain/journey';
import type { BookingKind, MyBooking } from '@/features/customer/domain/myBookings';
import { useMyBookings } from '@/features/customer/hooks/useMyBookings';
import { useSaved } from '@/features/customer/hooks/useSaved';
import { AccountCover, COVER_RISE } from '@/features/customer/ui/AccountCover';
import { BookingRail } from '@/features/customer/ui/BookingRail';
import { JourneyCard } from '@/features/customer/ui/JourneyCard';
import { SavedRail } from '@/features/customer/ui/SavedRail';
import { useAvatar } from '@/features/customer/hooks/useAvatar';
import { useProfile } from '@/features/customer/hooks/useProfile';
import { AvatarSheet } from '@/features/customer/ui/AvatarSheet';
import { initials } from '@/features/customer/ui/initials';
import { CHAT_WITH_NORA, HELP_CENTRE } from '@/features/customer/ui/noraWords';
import { openWeb } from '@/features/customer/ui/links';
import { ProfileCard } from '@/features/customer/ui/ProfileCard';
import { APP_VERSION, clock } from '@/shared/api/instance';
import { HELP_URL, TERMS_URL } from '@/shared/config/store';
import { lagosToday } from '@/shared/lib/lagosDay';
import { formatNigerianPhone } from '@/shared/lib/phone';
import { space } from '@/shared/theme';
import {
  ErrorState,
  Icon,
  ListRow,
  Screen,
  SectionHeader,
  SkeletonRows,
  Stack,
  SeeAll,
  Text,
} from '@/shared/ui';

const ADD = 'Not provided';
/** The rails show the newest few; See all opens the tab. */
const RAIL_MAX = 10;

function Section({
  title,
  count,
  onSeeAll,
  children,
}: {
  title: string;
  count: number;
  onSeeAll: () => void;
  children: ReactNode;
}) {
  return (
    <Stack gap="s2">
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s3 }}>
        <View style={{ flex: 1 }}>
          <SectionHeader label={title} />
        </View>
        <SeeAll section={title} count={count} onPress={onSeeAll} />
      </View>
      {children}
    </Stack>
  );
}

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
  /** Opens Edit profile, where every detail is changed in one form. */
  onEditProfile: () => void;
  onOpenBooking: (kind: BookingKind, id: string) => void;
  onOpenListing: (kind: SavedItem['kind'], id: string) => void;
  /** The Bookings and Saved tabs, from the rails' See all. */
  onSeeBookings: () => void;
  onSeeSaved: () => void;
};

// Spec C14; Mobbin §6.
export function AccountScreen({
  userId,
  email,
  modeSwitcher,
  onSignOut,
  onPrivacy,
  onChatWithNora,
  onEditProfile,
  onOpenBooking,
  onOpenListing,
  onSeeBookings,
  onSeeSaved,
}: Props) {
  const { profile, loading, refetch } = useProfile(userId);
  const { avatar, choose } = useAvatar(userId);
  const [picking, setPicking] = useState(false);
  const name = profile?.name ?? '';
  const shown = profile?.email ?? email;
  const my = useMyBookings(userId);
  const saved = useSaved(userId);
  const lists = my.bookings;
  const trip = lists === null ? null : journeyOf(lists);
  const all = lists === null ? [] : [...lists.today, ...lists.upcoming, ...lists.past];
  const rail = all.slice(0, RAIL_MAX);
  const open = (b: MyBooking) => {
    onOpenBooking(b.kind, b.id);
  };
  const nextStamp = trip?.stamps.at(-1);
  const nextLine =
    trip?.next == null || nextStamp?.next !== true
      ? null
      : `${trip.next.kind === 'event' ? 'Next event' : 'Next stay'} · ${nextStamp.label}, ${nextStamp.date}`;

  let details: ReactNode;
  if (profile !== null) {
    const rows: { key: string; title: string; value: string | null }[] = [
      { key: 'name', title: 'Name', value: profile.name === '' ? null : profile.name },
      {
        key: 'phone',
        title: 'Phone',
        value: profile.phone === null ? null : formatNigerianPhone(profile.phone),
      },
      { key: 'state', title: 'State', value: profile.state },
      { key: 'address', title: 'Address', value: profile.address },
    ];
    // Owner, 2026-12-24 (direction D): the details are shown here, not edited here; Edit profile
    // on the card changes one or all of them in one form.
    details = rows.map((r) => <ListRow key={r.key} title={r.title} subtitle={r.value ?? ADD} />);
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

  // Owner, 2026-12-24/25: the photo cover (P4), the journey so far (M2), big booking cards (T4)
  // and a saved rail (T2), then the details and links. Section titles keep the shared role.
  return (
    <Screen scroll overlayHeader>
      <AccountCover image={trip?.cover ?? null} nextLine={nextLine} />
      <View style={{ marginTop: -(COVER_RISE + space.s5) }}>
        <ProfileCard
          name={name}
          email={shown}
          place={profile?.state ?? null}
          avatar={avatar}
          onChangePicture={() => {
            setPicking(true);
          }}
          onEditProfile={onEditProfile}
        />
      </View>
      {trip === null ? null : <JourneyCard journey={trip} onOpen={open} />}
      {modeSwitcher}
      {rail.length === 0 ? null : (
        <Section title="Your bookings" count={all.length} onSeeAll={onSeeBookings}>
          <BookingRail bookings={rail} today={lagosToday(clock.serverNow())} onOpen={open} />
        </Section>
      )}
      {saved.items.length === 0 ? null : (
        <Section title="Saved" count={saved.items.length} onSeeAll={onSeeSaved}>
          <SavedRail
            items={saved.items.slice(0, RAIL_MAX)}
            onOpen={(item) => {
              onOpenListing(item.kind, item.listingId);
            }}
            onToggle={(item) => {
              void saved.toggle(item);
            }}
          />
        </Section>
      )}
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
        <ListRow
          title="Sign out"
          leading={<Icon as={LogOut} size="md" />}
          onPress={onSignOut}
          testID="account-sign-out"
        />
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
    </Screen>
  );
}
