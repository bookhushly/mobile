import { Heart, Mail, QrCode, ReceiptText, Ticket, Wallet } from 'lucide-react-native';

import type { Category } from '@/features/customer/domain/discover';
import { BenefitList, type Benefit } from '@/features/customer/ui/BenefitList';
import { BrowseTiles } from '@/features/customer/ui/BrowseTiles';
import { CoverPage } from '@/features/customer/ui/CoverPage';
import { Button, SectionHeader, Stack } from '@/shared/ui';

/** Account has its own signed-out page (SignedOutAccount). */
export type SignedOutTabName = 'saved' | 'bookings' | 'wallet';

type Props = {
  tab: SignedOutTabName;
  onSignIn: () => void;
  onCreateAccount: () => void;
  /** The listings of one category, which need no account. */
  onBrowse: (category: Category) => void;
};

const HOTEL = require('../../../../assets/images/auth/hotel.webp') as number;
const APARTMENT = require('../../../../assets/images/auth/apartment.webp') as number;
const EVENT = require('../../../../assets/images/auth/event.webp') as number;
const TRIP = require('../../../../assets/images/trips/trip.webp') as number;
// The same photo at the cover's size: the card copy is 720 wide and went soft across the page.
const TRIP_COVER = require('../../../../assets/images/trips/trip-cover.webp') as number;

type Copy = {
  page: string;
  cover: number;
  photos: readonly [number, number, number];
  kind: 'booking' | 'saved';
  photosLabel: string;
  title: string;
  message: string;
  benefitsTitle: string;
  benefits: readonly Benefit[];
  browseTitle: string;
};

const COPY: Record<SignedOutTabName, Copy> = {
  bookings: {
    page: 'Bookings',
    cover: EVENT,
    photos: [APARTMENT, HOTEL, TRIP],
    kind: 'booking',
    photosLabel: 'Three booking cards',
    title: 'Your bookings live here',
    message: 'Tickets, check-in codes and dates in one place',
    benefitsTitle: 'What you’ll find here',
    benefits: [
      {
        icon: Ticket,
        title: 'Your tickets on your phone',
        line: 'Shown at the gate, even with no signal',
      },
      { icon: QrCode, title: 'Your check-in code', line: 'Ready to show when you arrive' },
      {
        icon: Mail,
        title: 'Bookings you made as a guest',
        line: 'Use the same email and we’ll help you add them',
      },
    ],
    browseTitle: 'Find something to book',
  },
  saved: {
    page: 'Saved',
    cover: TRIP_COVER,
    photos: [APARTMENT, EVENT, HOTEL],
    kind: 'saved',
    photosLabel: 'An apartment, an event and a hotel, each saved',
    title: 'Keep the places you like',
    message: 'Save as you browse, then find them all here',
    benefitsTitle: 'What you can save',
    benefits: [
      {
        icon: Heart,
        title: 'Stays and events in one list',
        line: 'Hotels, apartments and events, side by side',
      },
      {
        icon: Ticket,
        title: 'Ready when you are',
        line: 'Open a saved place and book it from there',
      },
    ],
    browseTitle: 'Find something to save',
  },
  // Only what the wallet does for everyone today: adding and withdrawing have their own switches.
  wallet: {
    page: 'Wallet',
    cover: HOTEL,
    photos: [EVENT, APARTMENT, TRIP],
    kind: 'booking',
    photosLabel: 'Three booking cards',
    title: 'Your Bookhushly wallet',
    message: 'Your balance, ready for your next booking',
    benefitsTitle: 'What it does',
    benefits: [
      {
        icon: Wallet,
        title: 'Pay with your balance',
        line: 'Hotels, apartments, events, cars and more',
      },
      {
        icon: ReceiptText,
        title: 'Every wallet payment in one list',
        line: 'What came in, what went out and when',
      },
    ],
    browseTitle: 'Find something to book',
  },
};

// Owner, 2026-12-25 (B1 on the design canvas): the signed-out Account's shape. A photo cover, three
// cards where the content will be, the two buttons, what the tab holds, then a way to browse.
export function SignedOutTab({ tab, onSignIn, onCreateAccount, onBrowse }: Props) {
  const c = COPY[tab];
  return (
    <CoverPage
      page={c.page}
      cover={c.cover}
      photos={c.photos}
      kind={c.kind}
      photosLabel={c.photosLabel}
      title={c.title}
      message={c.message}
      testID="signed-out"
      actions={
        <>
          <Button label="Create account" onPress={onCreateAccount} />
          <Button variant="tonal" label="Sign in" onPress={onSignIn} />
        </>
      }
    >
      <Stack gap="s5">
        <SectionHeader label={c.benefitsTitle} />
        <BenefitList items={c.benefits} />
      </Stack>
      <Stack gap="s5">
        <SectionHeader label={c.browseTitle} />
        <BrowseTiles onBrowse={onBrowse} />
      </Stack>
    </CoverPage>
  );
}
