import { useIsFocused } from 'expo-router';
import { useState } from 'react';
import { RefreshControl, View } from 'react-native';

import type { SavedItem } from '@/features/customer/api/savedDb';
import type { Category, ListingKind } from '@/features/customer/domain/discover';
import { minuteOf } from '@/features/customer/domain/listingCard';
import { savedPage, type SavedCard } from '@/features/customer/domain/savedPage';
import { useMyBookings } from '@/features/customer/hooks/useMyBookings';
import { useProfile } from '@/features/customer/hooks/useProfile';
import { useSaved } from '@/features/customer/hooks/useSaved';
import { useSavedFacts } from '@/features/customer/hooks/useSavedFacts';
import { useSavedNotices } from '@/features/customer/hooks/useSavedNotices';
import { useServerMinute } from '@/features/customer/hooks/useServerNow';
import { useSteadyReads } from '@/features/customer/hooks/useSteadyReads';
import { AccountCover, COVER_CLOCK, COVER_RISE } from '@/features/customer/ui/AccountCover';
import { BrowseTiles } from '@/features/customer/ui/BrowseTiles';
import { CoverPage } from '@/features/customer/ui/CoverPage';
import { PillButton } from '@/features/customer/ui/PillButton';
import { SavedBanner, savedBannerShown } from '@/features/customer/ui/SavedBanner';
import { SavedLeadCard } from '@/features/customer/ui/SavedLeadCard';
import { SavedRow } from '@/features/customer/ui/SavedRow';
import { SavedStayCard } from '@/features/customer/ui/SavedStayCard';
import { lagosToday } from '@/shared/lib/lagosDay';
import { untilOffline } from '@/shared/lib/untilOffline';
import { space } from '@/shared/theme';
import {
  Button,
  refreshColors,
  Screen,
  SectionHeader,
  SkeletonRows,
  Stack,
  Text,
} from '@/shared/ui';

const COVER = require('../../../../assets/images/trips/trip-cover.webp') as number;
const APARTMENT = require('../../../../assets/images/auth/apartment.webp') as number;
const EVENT = require('../../../../assets/images/auth/event.webp') as number;
const HOTEL = require('../../../../assets/images/auth/hotel.webp') as number;
/** The lead card rises this far into the cover's foot. */
const CARD_RISE = COVER_RISE + space.s5;
/** A list shows this many, then this many more at a tap (someone can save 500). */
const STEP = 10;

type Props = {
  userId: string;
  onOpenListing: (kind: ListingKind, id: string) => void;
  /** The empty state's one action: back to Explore. */
  onBrowse: () => void;
  onBrowseCategory: (category: Category) => void;
  /** A stale session on a heart: the route signs out so the customer can sign in again. */
  onSignInAgain: () => void;
};

function SavedList({
  title,
  cards,
  onOpen,
  onToggle,
}: {
  title: string;
  cards: readonly SavedCard[];
  onOpen: (i: SavedItem) => void;
  onToggle: (i: SavedItem) => void;
}) {
  const [count, setCount] = useState(STEP);
  if (cards.length === 0) return null;
  const shown = cards.slice(0, count);
  return (
    <View>
      <SectionHeader label={title} />
      {shown.map((c, i) => (
        <SavedRow
          key={c.item.id}
          card={c}
          last={i === shown.length - 1}
          onOpen={() => {
            onOpen(c.item);
          }}
          onToggle={() => {
            onToggle(c.item);
          }}
        />
      ))}
      {cards.length > count ? (
        <PillButton
          label="Show more"
          onPress={() => {
            setCount(count + STEP);
          }}
        />
      ) : null}
    </View>
  );
}

// Owner, 2026-12-25 (D on the design canvas): Saved speaks to the person. The next thing they
// saved leads over its photo, then saved events during a stay they booked, then the rest.
export function SavedScreen({
  userId,
  onOpenListing,
  onBrowse,
  onBrowseCategory,
  onSignInAgain,
}: Props) {
  const saved = useSaved(userId);
  const { items } = saved;
  const { facts, pending, refetch: refetchFacts } = useSavedFacts(items);
  const { profile, loading: profileLoading } = useProfile(userId);
  const { bookings, loading: bookingsLoading, refetch: refetchBookings } = useMyBookings(userId);
  const [refreshing, setRefreshing] = useState(false);
  const name = profile?.name ?? null;
  const { shown, release } = useSteadyReads({
    listed: !saved.loading && items.length > 0,
    ready: !pending && !bookingsLoading && !profileLoading,
    focused: useIsFocused(),
    reads: { facts, bookings, name },
  });
  // State, not a read during render: React Compiler would keep that until the data changed.
  const nowMs = minuteOf(useServerMinute());
  useSavedNotices(saved);

  const refresh = () => {
    // A refresh shows the server's truth: an old Undo or error no longer applies.
    saved.dismissUndo();
    saved.clearWriteError();
    setRefreshing(true);
    void untilOffline(Promise.all([saved.refetch(), refetchFacts(), refetchBookings()])).finally(
      () => {
        release();
        setRefreshing(false);
      },
    );
  };
  const open = (i: SavedItem) => {
    onOpenListing(i.kind, i.listingId);
  };
  const toggle = (i: SavedItem) => {
    // The stored snapshot, so Undo writes back exactly what was saved.
    void saved.toggle({
      listingId: i.listingId,
      kind: i.kind,
      title: i.title,
      image: i.image,
      location: i.location,
    });
  };
  const footer = savedBannerShown(saved) ? (
    <SavedBanner saved={saved} onSignInAgain={onSignInAgain} />
  ) : undefined;
  const refreshControl = (
    <RefreshControl refreshing={refreshing} onRefresh={refresh} {...refreshColors} />
  );

  // States on Bookings (owner, 2026-12-25): a tab with nothing to list opens on the same cover.
  if (!saved.loading && items.length === 0)
    return saved.error ? (
      <CoverPage
        page="Saved"
        cover={COVER}
        photos={[APARTMENT, EVENT, HOTEL]}
        kind="saved"
        faded
        photosLabel="Three saved cards, faded"
        title="Your saved list is safe"
        message="We couldn’t load it just now. Check your connection, then try again."
        testID="saved-error"
        announce
        footer={footer}
        refreshControl={refreshControl}
        actions={<Button label="Try again" loading={refreshing} onPress={refresh} />}
      />
    ) : (
      <CoverPage
        page="Saved"
        cover={COVER}
        photos={[APARTMENT, EVENT, HOTEL]}
        kind="saved"
        photosLabel="An apartment, an event and a hotel, each saved"
        title="Nothing saved yet"
        message="Tap the heart on anything you like to keep it here"
        testID="saved-empty"
        footer={footer}
        refreshControl={refreshControl}
        actions={<Button label="Find something to save" onPress={onBrowse} />}
      >
        <Stack gap="s5">
          <SectionHeader label="Or start here" />
          <BrowseTiles onBrowse={onBrowseCategory} />
        </Stack>
      </CoverPage>
    );

  const lists = shown?.reads.bookings ?? null;
  const page =
    saved.loading || shown === null
      ? null
      : savedPage({
          items,
          facts: shown.reads.facts,
          bookings: lists === null ? null : [...lists.today, ...lists.upcoming],
          settled: shown.settled,
          name: shown.reads.name,
          today: lagosToday(nowMs),
          nowMs,
        });
  const lead = page?.lead ?? null;
  return (
    <Screen
      scroll
      overlayHeader
      overlayUntil={COVER_CLOCK}
      footer={footer}
      refreshControl={refreshControl}
    >
      <AccountCover title="Saved" image={lead?.image ?? null} nextLine={null} fallback={COVER} />
      {page === null ? <SkeletonRows count={4} /> : null}
      {lead === null ? null : (
        <View style={{ marginTop: -CARD_RISE }}>
          <SavedLeadCard
            lead={lead}
            onOpen={() => {
              open(lead.item);
            }}
            onToggle={() => {
              toggle(lead.item);
            }}
          />
        </View>
      )}
      {page?.during.map((stay) => (
        <Stack key={stay.key} gap="s5">
          <View>
            <SectionHeader label={`While you’re in ${stay.place}`} />
            <Text variant="bodySm" tone="textSecondary">
              {stay.line}
            </Text>
          </View>
          {stay.events.map((e) => (
            <SavedStayCard
              key={e.item.id}
              card={e}
              onOpen={() => {
                open(e.item);
              }}
              onToggle={() => {
                toggle(e.item);
              }}
            />
          ))}
        </Stack>
      ))}
      <SavedList
        title={lead?.item.kind === 'event' ? 'More events you saved' : 'Events you saved'}
        cards={page?.events ?? []}
        onOpen={open}
        onToggle={toggle}
      />
      <SavedList
        title="Places you’d like to stay"
        cards={page?.stays ?? []}
        onOpen={open}
        onToggle={toggle}
      />
    </Screen>
  );
}
