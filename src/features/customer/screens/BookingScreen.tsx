import { useQueryClient } from '@tanstack/react-query';
import { SearchX } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';

import type { BookingKind } from '@/features/customer/domain/myBookings';
import { customerKeys } from '@/features/customer/hooks/customerKeys';
import { useTransferredAway } from '@/features/customer/hooks/sentNotice';
import { useBooking } from '@/features/customer/hooks/useBooking';
import { NoticeScreen } from '@/features/customer/screens/NoticeScreen';
import { ApartmentDetails } from '@/features/customer/ui/ApartmentDetails';
import type { ActionTarget } from '@/features/customer/ui/actionTarget';
import { BookingFrame, type PayHandlers } from '@/features/customer/ui/BookingFrame';
import { EventDetails } from '@/features/customer/ui/EventDetails';
import { HotelDetails } from '@/features/customer/ui/HotelDetails';
import { ManageSection } from '@/features/customer/ui/ManageSection';
import { NeedHelpRow } from '@/features/customer/ui/NeedHelpRow';
import { SavedDetails } from '@/features/customer/ui/SavedDetails';
import type { IsoDate } from '@/shared/lib/lagosDay';
import { ErrorState } from '@/shared/ui';

type Handlers = {
  onBack: () => void;
  onShowTickets: (bookingId: string) => void;
  onShowCheckInCode: (bookingId: string) => void;
  /** After a transfer: back to Bookings (the booking is no longer this user's). */
  onTransferred: () => void;
  /** A cancelled booking's refund went to the wallet. */
  onSeeWallet: () => void;
  /** "Need help?": opens the Nora chat. */
  onHelp: () => void;
} & PayHandlers;
type Props = Handlers & {
  userId: string;
  /** The session email (a transfer never goes to it). */
  email: string;
  /** null: the route params weren't a booking kind and UUID. */
  booking: { kind: BookingKind; id: string } | null;
  /** From a review request: open on the review form when a review can still be left. */
  openReview?: boolean;
};

function NotYours({ onBack }: { onBack: () => void }) {
  return (
    <NoticeScreen
      title="Booking"
      icon={SearchX}
      heading="This booking isn’t on your account"
      onBack={onBack}
    />
  );
}

type Loaded<R> = ReturnType<typeof useBooking> & { row: R | null | undefined };

// Fresh row → its details; no such row (RLS) → not yours; failed with a saved copy → that copy;
// failed without one → error; else loading. A failure never reads as "not yours" (C17).
function settle<R>(
  b: Loaded<R>,
  userId: string,
  h: Handlers,
  details: (row: R) => ReactNode,
): ReactNode {
  if (b.row !== undefined && b.row !== null) return details(b.row);
  if (b.row === null) return <NotYours onBack={h.onBack} />;
  if (b.fromWallet !== null)
    return (
      <SavedDetails
        entry={b.fromWallet}
        userId={userId}
        savedAt={b.savedAt}
        onBack={h.onBack}
        onRefresh={b.refetch}
        onShowTickets={h.onShowTickets}
        onShowCheckInCode={h.onShowCheckInCode}
        onHelp={h.onHelp}
      />
    );
  return (
    <BookingFrame onBack={h.onBack} onRefresh={b.refetch} loading={!b.error}>
      {b.error ? (
        <ErrorState
          title="Couldn’t load this booking"
          message="Check your connection and try again."
          onRetry={() => {
            void b.refetch();
          }}
        />
      ) : null}
    </BookingFrame>
  );
}

type One = Handlers & { userId: string; email: string; id: string; openReview: boolean };

// "If your plans change", then "Need help?"; a received event has only the help section.
function manage(
  p: One,
  target: ActionTarget | null,
  b: { today: IsoDate; fresh: boolean },
  reviewTaps: number,
): ReactNode {
  return (
    <>
      {target === null ? null : (
        <ManageSection
          userId={p.userId}
          email={p.email}
          target={target}
          today={b.today}
          // Not on the list's older copy: it may say the booking can't be reviewed yet.
          reviewRequest={p.openReview ? (b.fresh ? 'ready' : 'waiting') : undefined}
          onTransferred={p.onTransferred}
          onSeeWallet={p.onSeeWallet}
          reviewTaps={reviewTaps}
        />
      )}
      <NeedHelpRow onPress={p.onHelp} />
    </>
  );
}

// The card's "Write a review" and the form it opens sit at opposite ends of the page.
function useReviewTaps(): [number, () => void] {
  const [taps, setTaps] = useState(0);
  return [
    taps,
    () => {
      setTaps((n) => n + 1);
    },
  ];
}

// Pull to refresh also reads the refund line again: it is a separate answer from the server.
function useFreshBooking<K extends BookingKind>(userId: string, kind: K, id: string) {
  const qc = useQueryClient();
  const b = useBooking(userId, kind, id);
  return {
    ...b,
    refetch: () => {
      void qc.invalidateQueries({ queryKey: customerKeys.refundNote(userId, kind, id) });
      return b.refetch();
    },
  };
}

function EventBooking(p: One) {
  const { userId, id, ...h } = p;
  const b = useFreshBooking(userId, 'event', id);
  const [reviewTaps, tapReview] = useReviewTaps();
  // Final review minor 1 / fix 9: once this user has just sent the tickets away, the booking
  // reads as not found; that is the transfer working, never "isn't on your account".
  const away = useTransferredAway(userId, id);
  if (away && b.row === null) return <BookingFrame onBack={h.onBack} />;
  return settle(b, userId, h, (row) => (
    <EventDetails
      row={row}
      userId={userId}
      email={p.email}
      pay={h}
      today={b.today}
      onBack={h.onBack}
      onRefresh={b.refetch}
      onShowTickets={h.onShowTickets}
      received={b.received ?? null}
      manage={manage(p, b.received ? null : { kind: 'event', row }, b, reviewTaps)}
      onHelp={h.onHelp}
      onReview={tapReview}
    />
  ));
}

function HotelBooking(p: One) {
  const { userId, id, ...h } = p;
  const b = useFreshBooking(userId, 'hotel', id);
  const [reviewTaps, tapReview] = useReviewTaps();
  return settle(b, userId, h, (row) => (
    <HotelDetails
      row={row}
      userId={userId}
      pay={h}
      today={b.today}
      onBack={h.onBack}
      onRefresh={b.refetch}
      onShowCheckInCode={h.onShowCheckInCode}
      manage={manage(p, { kind: 'hotel', row }, b, reviewTaps)}
      onHelp={h.onHelp}
      onReview={tapReview}
    />
  ));
}

function ApartmentBooking(p: One) {
  const { userId, id, ...h } = p;
  const b = useFreshBooking(userId, 'apartment', id);
  const [reviewTaps, tapReview] = useReviewTaps();
  return settle(b, userId, h, (row) => (
    <ApartmentDetails
      row={row}
      userId={userId}
      pay={h}
      today={b.today}
      onBack={h.onBack}
      onRefresh={b.refetch}
      manage={manage(p, { kind: 'apartment', row }, b, reviewTaps)}
      onHelp={h.onHelp}
      onReview={tapReview}
    />
  ));
}

// C12: one booking's details, per kind.
export function BookingScreen({ userId, email, booking, openReview = false, ...h }: Props) {
  if (booking === null) return <NotYours onBack={h.onBack} />;
  const one = { userId, email, id: booking.id, openReview, ...h };
  switch (booking.kind) {
    case 'event':
      return <EventBooking key={booking.id} {...one} />;
    case 'hotel':
      return <HotelBooking key={booking.id} {...one} />;
    case 'apartment':
      return <ApartmentBooking key={booking.id} {...one} />;
  }
}
