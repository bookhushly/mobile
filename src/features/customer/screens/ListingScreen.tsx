import { ArrowLeft } from 'lucide-react-native';
import { useContext, useRef, useState } from 'react';
import { View, type ScrollView } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

import {
  waitlistOffered,
  webListingUrl,
  type ListingKind,
} from '@/features/customer/domain/discover';
import { policyText } from '@/features/customer/domain/plainText';
import {
  apartmentSpecs,
  eventDateLine,
  hotelFacts,
  stayKindLine,
} from '@/features/customer/domain/listingDetail';
import { minuteOf } from '@/features/customer/domain/listingCard';
import { useIsTestListing, useListing } from '@/features/customer/hooks/useListing';
import { useReviews } from '@/features/customer/hooks/useReviews';
import { useSaved } from '@/features/customer/hooks/useSaved';
import { useSavedNotices } from '@/features/customer/hooks/useSavedNotices';
import { useWebNote } from '@/features/customer/hooks/useWebNote';
import { ListingNotFound } from '@/features/customer/screens/ListingNotFound';
import { AmenityRows } from '@/features/customer/ui/AmenityList';
import { ApartmentBody } from '@/features/customer/ui/ApartmentBody';
import { DetailSection } from '@/features/customer/ui/DetailSection';
import { loadFailedMessage } from '@/features/customer/ui/discoverLabels';
import { EventBody } from '@/features/customer/ui/EventBody';
import { EventHero } from '@/features/customer/ui/EventHero';
import { EventWaitlist } from '@/features/customer/ui/EventWaitlist';
import { Gallery } from '@/features/customer/ui/Gallery';
import { GalleryViewer } from '@/features/customer/ui/GalleryViewer';
import { HotelBody } from '@/features/customer/ui/HotelBody';
import { openMaps, openWeb } from '@/features/customer/ui/links';
import { ListingActions, shareListing } from '@/features/customer/ui/ListingActions';
import { ListingFooter, WEB_NOTE } from '@/features/customer/ui/ListingFooter';
import { OrganiserCard } from '@/features/customer/ui/OrganiserCard';
import { OrganiserFollow } from '@/features/customer/ui/OrganiserFollow';
import { listingSummary } from '@/features/customer/ui/listingSummary';
import { ReadMoreText } from '@/features/customer/ui/ReadMoreText';
import {
  AllReviewsSheet,
  REVIEWS_PAGE,
  ReviewsSection,
} from '@/features/customer/ui/ReviewsSection';
import { SavedBanner, savedBannerShown } from '@/features/customer/ui/SavedBanner';
import { SHEET_OVERLAP, StayOverview } from '@/features/customer/ui/StayOverview';
import { TICKETS_BACK } from '@/features/customer/ui/waitlistWords';
import { WhereSection } from '@/features/customer/ui/WhereSection';
import { clock } from '@/shared/api/instance';
import {
  CHECKOUT_EVENTS_ENABLED,
  CHECKOUT_PAYMENTS_ENABLED,
  CHECKOUT_STAYS_ENABLED,
  EVENT_WAITLIST_ENABLED,
  ORGANISER_FOLLOW_ENABLED,
} from '@/shared/config/features';
import { space } from '@/shared/theme';
import {
  Banner,
  ErrorState,
  Header,
  IconButton,
  Screen,
  Sheet,
  SkeletonRows,
  useDensity,
  useMotionTier,
} from '@/shared/ui';

const KIND_WORD: Record<ListingKind, string> = {
  hotel: 'Hotel',
  apartment: 'Apartment',
  event: 'Event',
};

/** Where in-app checkout starts (P22): Select for the listing, or a hotel's room type. */
export type CheckoutTarget = { kind: ListingKind; listingId: string; roomTypeId?: string };

type Props = {
  kind: ListingKind;
  id: string;
  userId: string;
  /** Opens checkout's Select step (P2, behind the kind's switch). */
  onCheckout: (to: CheckoutTarget) => void;
  onBack: () => void;
  onSignInAgain: () => void;
};

// One Modal at a time: the photo viewer, all amenities, or all reviews.
type Open = { to: 'photos'; index: number } | { to: 'amenities' } | { to: 'reviews' } | null;

/**
 * Spec P2: whether this listing books in the app. Each kind needs its switch, and payments, except
 * a free event (every tier ₦0), which needs no payment.
 */
function inApp(kind: ListingKind, free: boolean): boolean {
  if (kind === 'event') return CHECKOUT_EVENTS_ENABLED && (CHECKOUT_PAYMENTS_ENABLED || free);
  return CHECKOUT_STAYS_ENABLED && CHECKOUT_PAYMENTS_ENABLED;
}

// Spec §3 Listing, D4, D5, D10–D14: gallery, overview, the kind's sections, description,
// reviews (stays only), and a sticky footer: in-app checkout behind its switch (P2), else the
// hand-off to bookhushly.com.
export function ListingScreen({ kind, id, userId, onCheckout, onBack, onSignInAgain }: Props) {
  const listing = useListing(kind, id);
  const isTest = useIsTestListing(kind, id);
  // Perf review P5: reviews start with the detail (the id is already a valid UUID here), one
  // query shared by the section and the sheet. Events have none in 4b.
  const reviews = useReviews(kind === 'apartment' ? 'apartment' : 'hotel', id, REVIEWS_PAGE, {
    enabled: kind !== 'event',
  });
  const saved = useSaved(userId);
  useSavedNotices(saved);
  const note = useWebNote();
  const [open, setOpen] = useState<Open>(null);
  // The event's ink hero is taller than a photo, so the floating header's white bar waits until
  // the hero's foot has passed under the header (it faded in over the ink at a fixed 240,
  // 2026-12-22 screenshots). Header height: the top inset, the round buttons, 8 above and below.
  const [heroFoot, setHeroFoot] = useState<number | null>(null);
  const insetTop = useContext(SafeAreaInsetsContext)?.top ?? 0;
  const { minTarget } = useDensity();
  const headerHeight = insetTop + minTarget + space.s3 * 2;
  // The one-time sign-in note, shown on the first tap of the hand-off (U1).
  const [noteOpen, setNoteOpen] = useState(false);
  // A waitlist join found tickets on sale again (409): said once, above the booking that returns.
  const [ticketsBack, setTicketsBack] = useState(false);
  const scroll = useRef<ScrollView>(null);
  const roomsY = useRef<number | null>(null);
  const reviewsY = useRef<number | null>(null);
  // Jumps within the page animate unless motion is off (UX review, 2026-12-03).
  const animated = useMotionTier() !== 'none';
  const close = () => {
    setOpen(null);
  };
  // Minute steps: early-bird prices turn on the clock.
  const now = minuteOf(clock.serverNow());
  const data = listing.data;
  if (data === null) return <ListingNotFound onBack={onBack} />;
  const s = data === undefined ? null : listingSummary(data, now);
  const url = webListingUrl(kind, id);
  const back = <IconButton icon={ArrowLeft} accessibilityLabel="Back" onPress={onBack} />;
  const header = (
    <Header
      title={KIND_WORD[kind]}
      left={back}
      right={
        s === null ? undefined : (
          <ListingActions kind={kind} id={id} summary={s} url={url} saved={saved} />
        )
      }
    />
  );
  // Loaded: the buttons float over the photo (Airbnb) or the dark hero (Luma), with no title bar.
  // Events keep only Back up there: Share and Save are tiles in the hero.
  const floating =
    s === null ? null : (
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        {back}
        {kind !== 'event' ? (
          <ListingActions kind={kind} id={id} summary={s} url={url} saved={saved} />
        ) : null}
      </View>
    );

  if (s === null || data === undefined)
    return (
      <Screen header={header}>
        {listing.error ? (
          <ErrorState
            title="Couldn’t load this listing"
            message={loadFailedMessage(listing.apiError)}
            onRetry={() => {
              void listing.refetch();
            }}
          />
        ) : (
          <SkeletonRows count={4} />
        )}
      </Screen>
    );

  // A hotel books per room type: with no rooms to choose, it stays on the hand-off.
  // A production test listing books like any other (owner, 2026-12-06: the app is tested end to
  // end before release); it pays in Paystack test mode (web feat/test-listing-paystack-test-mode),
  // and where the server still refuses (crypto, or test mode off) the 409 test_listing says so.
  const checkout = inApp(kind, s.free) && !('hotel' in data && data.roomTypes.length === 0);
  const blocked = s.action.blocked;
  const label = !checkout
    ? s.action.label
    : kind === 'event'
      ? 'Get tickets'
      : kind === 'hotel'
        ? // Short, so "From ₦150,000" keeps its room beside it on a 360 pt phone.
          'See rooms'
        : 'Book';
  const offered = EVENT_WAITLIST_ENABLED && 'event_date' in data && waitlistOffered(data, now);
  // Sold out again: the "tickets are back" note no longer holds.
  if (ticketsBack && offered) setTicketsBack(false);
  const book = () => {
    if (blocked !== null) return;
    if (checkout) {
      if (kind === 'hotel') {
        // Rooms not laid out yet: they sit near the end of the page.
        if (roomsY.current !== null) scroll.current?.scrollTo({ y: roomsY.current, animated });
        else scroll.current?.scrollToEnd({ animated });
        return;
      }
      onCheckout({ kind, listingId: id });
      return;
    }
    if (note.show && !noteOpen) {
      setNoteOpen(true);
      return;
    }
    closeNote();
    openWeb(url);
  };
  function closeNote() {
    setNoteOpen(false);
    if (note.show) note.markSeen();
  }
  const showAmenities = () => {
    setOpen({ to: 'amenities' });
  };
  const stay = kind === 'event' ? null : kind;
  // Final UX review U3: a stay's description comes right after the overview; an event's after
  // its date, venue and tickets.
  const about =
    s.description !== null ? (
      <DetailSection label="About">
        <ReadMoreText text={s.description} testID="description" />
      </DetailSection>
    ) : null;
  // The sign-in note answers the tap just made, so it wins over an older Undo or saved notice
  // (re-review L1); those come back once the note is closed.
  const notice = noteOpen ? (
    <Banner
      tone="info"
      message={WEB_NOTE}
      action={{ label: 'Continue', onPress: book }}
      onDismiss={closeNote}
      testID="web-note"
    />
  ) : ticketsBack ? (
    <Banner
      tone="info"
      message={TICKETS_BACK}
      onDismiss={() => {
        setTicketsBack(false);
      }}
      testID="tickets-back"
    />
  ) : savedBannerShown(saved) ? (
    <SavedBanner saved={saved} onSignInAgain={onSignInAgain} />
  ) : null;
  // Phase 5, behind its switch: a sold-out event offers its waitlist where booking would be. A
  // join answered 409 `tickets_available` re-reads the listing; "Tickets are available again." is
  // said only when the fresh read is no longer sold out (else the panel says try again).
  const waitlist = offered ? (
    <EventWaitlist
      userId={userId}
      eventId={id}
      onTicketsBack={async () => {
        const r = await listing.refetch();
        const fresh = typeof r === 'object' && !r.isError ? r.data : undefined;
        const back =
          fresh !== undefined &&
          fresh !== null &&
          'event_date' in fresh &&
          !waitlistOffered(fresh, minuteOf(clock.serverNow()));
        setTicketsBack(back);
        return back;
      }}
    />
  ) : undefined;
  const footer = (
    <ListingFooter
      price={s.price}
      when={'event_date' in data ? eventDateLine(data) : s.when}
      label={label}
      blocked={blocked}
      onBook={book}
      external={!checkout}
      notice={notice}
      waitlist={waitlist}
    />
  );

  const where =
    stay !== null && s.mapQuery !== null ? (
      <WhereSection place={s.area ?? s.mapQuery} query={s.mapQuery} />
    ) : null;
  const openPhoto = (index: number) => {
    setOpen({ to: 'photos', index });
  };

  return (
    <Screen
      scroll
      scrollRef={scroll}
      header={floating}
      footer={footer}
      overlayHeader
      {...(heroFoot !== null ? { overlayUntil: Math.max(0, heroFoot - headerHeight) } : {})}
    >
      {'event_date' in data ? (
        <View
          onLayout={(e) => {
            const { y, height } = e.nativeEvent.layout;
            setHeroFoot(y + height);
          }}
        >
          <EventHero
            title={s.title}
            when={eventDateLine(data)}
            venue={data.location?.trim() || null}
            images={s.images}
            onOpenPhoto={openPhoto}
            saved={saved.isSaved(kind, id)}
            savedReady={saved.ready}
            onToggleSaved={() => {
              void saved.toggle({
                listingId: id,
                kind,
                title: s.title,
                image: s.images[0] ?? null,
                location: s.area,
              });
            }}
            onShare={() => {
              shareListing(s.title, url);
            }}
            onDirections={
              data.location?.trim()
                ? () => {
                    openMaps(data.location?.trim() ?? '');
                  }
                : null
            }
          />
        </View>
      ) : (
        <>
          <Gallery
            kind={kind}
            title={s.title}
            images={s.images}
            onOpen={openPhoto}
            footInset={SHEET_OVERLAP}
          />
          <StayOverview
            title={s.title}
            kindWord={
              'apartment' in data && data.apartment.apartment_type?.trim()
                ? stayKindLine('apartment', data.apartment.apartment_type, null)
                : null
            }
            place={s.area ?? s.mapQuery}
            specs={'apartment' in data ? apartmentSpecs(data.apartment) : null}
            rating={s.rating}
            highlights={'hotel' in data ? hotelFacts(data.hotel) : []}
            onOpenMap={
              s.mapQuery !== null
                ? () => {
                    if (s.mapQuery !== null) openMaps(s.mapQuery);
                  }
                : undefined
            }
            onOpenReviews={() => {
              // Reviews on the page: scroll to them; none shown there (still loading, failed or
              // empty): the full list in its sheet, so the tap is never silent.
              if (reviews.reviews.length > 0 && reviewsY.current !== null)
                scroll.current?.scrollTo({ y: reviewsY.current, animated });
              else setOpen({ to: 'reviews' });
            }}
          />
        </>
      )}
      {isTest ? (
        <Banner
          tone="neutral"
          message="This is a test listing. Book it to try the app and pay with a Paystack test card. No real money is taken."
          announceOnMount={false}
          testID="listing-test-notice"
        />
      ) : null}
      {stay !== null ? about : null}
      {'hotel' in data ? (
        <HotelBody
          listing={data}
          onShowAmenities={showAmenities}
          onRoomsAt={(y) => {
            roomsY.current = y;
          }}
          onSelectRoom={
            checkout
              ? (roomTypeId) => {
                  onCheckout({ kind: 'hotel', listingId: id, roomTypeId });
                }
              : undefined
          }
        />
      ) : 'apartment' in data ? (
        <ApartmentBody listing={data} onShowAmenities={showAmenities} />
      ) : (
        <EventBody event={data} stock={s.stock ?? 'onSale'} nowMs={now} />
      )}
      {stay === null ? about : null}
      {'event_date' in data ? (
        <>
          {policyText(data.cancellation_policy) !== null ? (
            <DetailSection label="Cancellation">
              <ReadMoreText text={policyText(data.cancellation_policy) ?? ''} />
            </DetailSection>
          ) : null}
          {data.vendor_name?.trim() ? (
            <DetailSection label="Organised by">
              {ORGANISER_FOLLOW_ENABLED && data.vendor_id ? (
                <OrganiserFollow
                  userId={userId}
                  vendorId={data.vendor_id}
                  name={data.vendor_name.trim()}
                />
              ) : (
                <OrganiserCard name={data.vendor_name.trim()} />
              )}
            </DetailSection>
          ) : null}
        </>
      ) : null}
      {where}
      {/* Same rule as ReviewsSection's own: nothing to show, no wrapper (no stray gap). */}
      {stay !== null && (reviews.loading || reviews.failed || reviews.reviews.length > 0) ? (
        <View
          onLayout={(e) => {
            reviewsY.current = e.nativeEvent.layout.y;
          }}
        >
          <ReviewsSection
            reviews={reviews}
            rating={s.rating}
            onSeeAll={() => {
              setOpen({ to: 'reviews' });
            }}
          />
        </View>
      ) : null}
      {open?.to === 'photos' ? (
        <GalleryViewer title={s.title} images={s.images} startIndex={open.index} onClose={close} />
      ) : null}
      {open?.to === 'amenities' ? (
        <Sheet visible title="All amenities" onClose={close} scroll>
          <AmenityRows items={s.amenities} />
        </Sheet>
      ) : null}
      {open?.to === 'reviews' && stay !== null ? (
        <AllReviewsSheet reviews={reviews} onClose={close} />
      ) : null}
    </Screen>
  );
}
