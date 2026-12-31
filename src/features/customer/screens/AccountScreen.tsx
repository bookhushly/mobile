import {
  ChevronRight,
  CircleHelp,
  FileText,
  LogOut,
  MessageCircle,
  ShieldCheck,
  Wallet,
  type LucideIcon,
} from 'lucide-react-native';
import { useIsFocused } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { View } from 'react-native';

import type { SavedItem } from '@/features/customer/api/savedDb';
import { journey as journeyOf } from '@/features/customer/domain/journey';
import type { BookingKind, MyBooking } from '@/features/customer/domain/myBookings';
import { useMyBookings } from '@/features/customer/hooks/useMyBookings';
import { useSaved } from '@/features/customer/hooks/useSaved';
import {
  AccountCover,
  COVER_CLOCK,
  PROFILE_COVER_HEIGHT,
} from '@/features/customer/ui/AccountCover';
import { BookingRail } from '@/features/customer/ui/BookingRail';
import { JourneyCard } from '@/features/customer/ui/JourneyCard';
import { SavedRail } from '@/features/customer/ui/SavedRail';
import { useAvatar } from '@/features/customer/hooks/useAvatar';
import { useWalletBalance } from '@/features/customer/hooks/useBalance';
import { useBalanceHidden } from '@/features/customer/hooks/useBalanceHidden';
import { useProfile } from '@/features/customer/hooks/useProfile';
import { AvatarSheet } from '@/features/customer/ui/AvatarSheet';
import { initials } from '@/features/customer/ui/initials';
import { CHAT_WITH_NORA, HELP_CENTRE } from '@/features/customer/ui/noraWords';
import { PICTURE_RISE, ProfileCard } from '@/features/customer/ui/ProfileCard';
import { APP_VERSION, clock } from '@/shared/api/instance';
import { formatNaira } from '@/shared/lib/formatNaira';
import { lagosToday } from '@/shared/lib/lagosDay';
import { formatNigerianPhone } from '@/shared/lib/phone';
import { space } from '@/shared/theme';
import { ErrorState, Icon, ListRow, Screen, SectionHeader, Stack, SeeAll, Text } from '@/shared/ui';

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
  onHelp: () => void;
  onTerms: () => void;
  /** Opens Edit profile, where every detail is changed in one form. */
  onEditProfile: () => void;
  onWallet: () => void;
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
  onHelp,
  onTerms,
  onEditProfile,
  onWallet,
  onOpenBooking,
  onOpenListing,
  onSeeBookings,
  onSeeSaved,
}: Props) {
  const { profile, loading, refetch } = useProfile(userId);
  const { avatar, choose } = useAvatar(userId);
  const [picking, setPicking] = useState(false);
  const { wallet } = useWalletBalance(userId, useIsFocused());
  const { hidden, load } = useBalanceHidden();
  useEffect(() => {
    void load();
  }, [load]);
  const spendable = wallet === null || wallet.locked ? null : wallet.known?.spendable;
  const walletLine =
    spendable == null || hidden !== false ? 'Refunds and withdrawals' : formatNaira(spendable);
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

  const link = (title: string, icon: LucideIcon, onPress: () => void) => (
    <ListRow
      title={title}
      leading={<Icon as={icon} size="md" />}
      onPress={onPress}
      trailing={<Icon as={ChevronRight} size="sm" tone="textSecondary" />}
    />
  );

  // Owner, 2026-12-24/25: the photo cover (P4), the journey so far (M2), big booking cards (T4)
  // and a saved rail (T2), then help, legal and sign out in one list (A1, 2026-12-26). The details live in Edit profile, not in a second list here.
  return (
    // The clock turns dark where the picture's white ring reaches it, on this shorter cover.
    <Screen scroll overlayHeader overlayUntil={COVER_CLOCK}>
      <AccountCover image={trip?.cover ?? null} nextLine={nextLine} height={PROFILE_COVER_HEIGHT} />
      <View style={{ marginTop: -(PICTURE_RISE + space.s5) }}>
        <ProfileCard
          name={name}
          email={shown}
          phone={profile?.phone == null ? null : formatNigerianPhone(profile.phone)}
          place={profile?.state ?? null}
          known={profile !== null}
          loading={loading && profile === null}
          avatar={avatar}
          onChangePicture={() => {
            setPicking(true);
          }}
          onEditProfile={onEditProfile}
        />
      </View>
      {/* A failed read, or an account with no details row: neither is a quiet blank. */}
      {!loading && profile === null ? (
        <ErrorState
          title="Couldn’t load your details"
          message="Check your connection and try again."
          onRetry={() => {
            void refetch();
          }}
        />
      ) : null}
      {trip === null ? null : <JourneyCard journey={trip} onOpen={open} />}
      {/* A vendor's money is in their earnings instead. */}
      {wallet?.vendor === true ? null : (
        <ListRow
          title="Wallet"
          subtitle={walletLine}
          leading={<Icon as={Wallet} size="md" />}
          onPress={onWallet}
          trailing={<Icon as={ChevronRight} size="sm" tone="textSecondary" />}
          testID="account-wallet"
        />
      )}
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
        <SectionHeader label="Help and legal" />
        <ListRow
          title={CHAT_WITH_NORA}
          subtitle="Answers in seconds, any time"
          leading={<Icon as={MessageCircle} size="md" />}
          onPress={onChatWithNora}
          trailing={<Icon as={ChevronRight} size="sm" tone="textSecondary" />}
          testID="account-chat-with-nora"
        />
        {link(HELP_CENTRE, CircleHelp, onHelp)}
        {link('Terms', FileText, onTerms)}
        <ListRow
          title="Privacy and data"
          leading={<Icon as={ShieldCheck} size="md" />}
          onPress={onPrivacy}
          trailing={<Icon as={ChevronRight} size="sm" tone="textSecondary" />}
          testID="account-privacy"
        />
        {/* Which account it is matters most when leaving it. */}
        <ListRow
          title="Sign out"
          subtitle={shown}
          numberOfLines={2}
          leading={<Icon as={LogOut} size="md" />}
          onPress={onSignOut}
          testID="account-sign-out"
        />
      </Stack>
      <Text variant="caption" tone="textSecondary" align="center">
        {`Version ${APP_VERSION}`}
      </Text>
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
