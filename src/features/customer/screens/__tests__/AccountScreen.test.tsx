import { fireEvent, render, screen } from '@testing-library/react-native';
import { openBrowserAsync } from 'expo-web-browser';

import type { SavedItem } from '@/features/customer/api/savedDb';
import type { MyBooking } from '@/features/customer/domain/myBookings';
import { useWalletBalance } from '@/features/customer/hooks/useBalance';
import { useBalanceHidden } from '@/features/customer/hooks/useBalanceHidden';
import type { Balance } from '@/features/customer/schemas/balance';
import { useMyBookings } from '@/features/customer/hooks/useMyBookings';
import { useProfile } from '@/features/customer/hooks/useProfile';
import { useSaved } from '@/features/customer/hooks/useSaved';
import { AccountScreen } from '@/features/customer/screens/AccountScreen';
import type { ProfileRow } from '@/features/customer/schemas/profile';
import { Text } from '@/shared/ui';

jest.mock('@/features/customer/hooks/useProfile', () => ({ useProfile: jest.fn() }));
jest.mock('@/features/customer/hooks/useMyBookings', () => ({ useMyBookings: jest.fn() }));
jest.mock('@/features/customer/hooks/useSaved', () => ({ useSaved: jest.fn() }));
jest.mock('@/features/customer/hooks/useBalance', () => ({ useWalletBalance: jest.fn() }));
jest.mock('expo-router', () => ({ useIsFocused: () => true }));
jest.mock('@/shared/api/instance', () => ({
  APP_VERSION: '1.2.3',
  clock: { serverNow: () => Date.parse('2026-12-25T12:00:00Z') },
}));
jest.mock('expo-web-browser', () => ({
  openBrowserAsync: jest.fn(() => Promise.resolve({ type: 'opened' })),
}));

const full: ProfileRow = {
  id: 'u1',
  email: 'ada@example.com',
  name: 'Ada Lovelace',
  phone: '+2348031234567',
  state: 'Lagos',
  address: '12 Marina Road',
};
const empty: ProfileRow = { ...full, phone: null, state: null, address: null };

function withProfile(p: ProfileRow | null, over: Partial<ReturnType<typeof useProfile>> = {}) {
  jest.mocked(useProfile).mockReturnValue({
    profile: p,
    loading: false,
    error: false,
    refetch: jest.fn(() => Promise.resolve()),
    ...over,
  });
}

function booking(p: Partial<MyBooking> = {}): MyBooking {
  return {
    kind: 'hotel',
    id: 'h1',
    title: 'The Lagoon House',
    place: 'Ikoyi, Lagos',
    start: '2027-01-22',
    end: '2027-01-29',
    time: '14:00',
    status: 'Confirmed',
    tone: 'success',
    paid: true,
    pending: false,
    when: 'upcoming',
    next: 'Fri 22 Jan to Fri 29 Jan',
    imageUrl: 'https://img/lagoon.jpg',
    createdAt: '2026-10-02T10:00:00Z',
    ...p,
  };
}
const done = booking({
  kind: 'event',
  id: 'e1',
  title: 'Afro Nation',
  start: '2026-12-14',
  end: '2026-12-14',
  time: '19:00',
  status: 'Completed',
  tone: 'neutral',
  when: 'past',
  next: 'Sun 14 Dec · 2 tickets',
});
const savedItem: SavedItem = {
  id: 's1',
  listingId: 'l1',
  kind: 'apartment',
  title: 'Ikoyi studio',
  image: null,
  location: 'Ikoyi',
  createdAt: '2026-12-01T00:00:00Z',
};
const toggle = jest.fn(() => Promise.resolve({ ok: true }));

function withTrips(upcoming: MyBooking[], past: MyBooking[], items: SavedItem[] = []) {
  jest.mocked(useMyBookings).mockReturnValue({
    bookings: { today: [], upcoming, past },
    today: '2026-12-25',
    rows: null,
    saved: null,
    loading: false,
    error: false,
    refetch: jest.fn(() => Promise.resolve()),
  });
  jest.mocked(useSaved).mockReturnValue({
    items,
    toggle,
  } as unknown as ReturnType<typeof useSaved>);
}

function withWallet(over: Partial<Balance> | null) {
  const wallet: Balance = {
    balance: 52500,
    locked: false,
    known: { spendable: 30000, on_hold: 22500, owed: 0 },
    vendor: false,
    ...over,
  };
  jest.mocked(useWalletBalance).mockReturnValue({
    wallet: over === null ? null : wallet,
    seen: null,
    reading: false,
  });
}

async function open(over: { modeSwitcher?: React.ReactNode } = {}) {
  const h = {
    onSignOut: jest.fn(),
    onPrivacy: jest.fn(),
    onHelp: jest.fn(),
    onTerms: jest.fn(),
    onChatWithNora: jest.fn(),
    onEditProfile: jest.fn(),
    onWallet: jest.fn(),
    onOpenBooking: jest.fn(),
    onOpenListing: jest.fn(),
    onSeeBookings: jest.fn(),
    onSeeSaved: jest.fn(),
  };
  await render(<AccountScreen userId="u1" email="ada@example.com" {...h} {...over} />);
  return h;
}

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  withTrips([], []);
  withWallet(null);
  useBalanceHidden.setState({ hidden: false });
});

afterEach(() => {
  jest.useRealTimers();
});

it('shows who it is, how to reach them, and which account signs out', async () => {
  withProfile(full);
  await open({ modeSwitcher: <Text>Mode switcher here</Text> });
  expect(screen.getByText('AL', { includeHiddenElements: true })).toBeTruthy();
  // The page title sits on the cover; the name sits under it.
  expect(screen.getByRole('header', { name: 'Account' })).toBeTruthy();
  expect(screen.getAllByText('Ada Lovelace').length).toBeGreaterThan(0);
  expect(screen.getByText('0803 123 4567 · Lagos')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Sign out, ada@example.com' })).toBeTruthy();
  expect(screen.getByText('Mode switcher here')).toBeTruthy();
  // The rest is in Edit profile, not listed again here.
  expect(screen.queryByText('12 Marina Road')).toBeNull();
  expect(screen.getByText('Version 1.2.3')).toBeTruthy();

  expect(openBrowserAsync).not.toHaveBeenCalled();
});

it('opens the Help centre and Terms in the app', async () => {
  withProfile({ ...empty, name: 'Ada' });
  const h = await open();
  await fireEvent.press(screen.getByRole('button', { name: 'Help centre' }));
  expect(h.onHelp).toHaveBeenCalledTimes(1);
  await fireEvent.press(screen.getByRole('button', { name: 'Terms' }));
  expect(h.onTerms).toHaveBeenCalledTimes(1);
});

it('falls back to the email letter for the avatar', async () => {
  withProfile({ ...empty, name: '' });
  await open();
  expect(screen.getByText('A', { includeHiddenElements: true })).toBeTruthy();
  expect(screen.getByText('Your account')).toBeTruthy();
});

it('says so when the details could not load', async () => {
  const refetch = jest.fn(() => Promise.resolve());
  withProfile(null, { error: true, refetch });
  await open();
  expect(screen.getByText('Couldn’t load your details')).toBeTruthy();
  // Not read is not missing: nothing is asked for.
  expect(screen.queryByText('Add your phone number')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
  expect(refetch).toHaveBeenCalledTimes(1);
});

it('sign out calls back; deleting lives one level down, under Privacy and data', async () => {
  withProfile(full);
  const h = await open();
  await fireEvent.press(screen.getByTestId('account-sign-out'));
  expect(h.onSignOut).toHaveBeenCalled();
  expect(screen.queryByText('Delete account')).toBeNull();
  await fireEvent.press(screen.getByTestId('account-privacy'));
  expect(h.onPrivacy).toHaveBeenCalled();
});

it('the picture opens a sheet of people; the pick is shown and kept', async () => {
  withProfile(full);
  await open();
  await fireEvent.press(screen.getByRole('button', { name: 'Change your picture' }));
  await fireEvent.press(screen.getByRole('radio', { name: 'Woman in a hijab' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Change your picture' }));
  expect(screen.getByRole('radio', { name: 'Woman in a hijab' })).toBeChecked();
  // A tone is saved in place: the sheet stays open to compare.
  await fireEvent.press(screen.getByRole('radio', { name: 'Light skin tone' }));
  expect(screen.getByRole('radio', { name: 'Light skin tone' })).toBeChecked();
  expect(screen.getByRole('radio', { name: 'Woman in a hijab' })).toBeChecked();
});

it('Help: Chat with Nora opens the chat', async () => {
  withProfile(full);
  const h = await open();
  expect(screen.getByRole('header', { name: 'Help and legal' })).toBeTruthy();
  await fireEvent.press(screen.getByTestId('account-chat-with-nora'));
  expect(h.onChatWithNora).toHaveBeenCalledTimes(1);
});

it('a missing phone is asked for once; Edit opens the one form', async () => {
  withProfile(empty);
  const h = await open();
  expect(screen.getByText('Add your phone number')).toBeTruthy();
  expect(screen.queryByText('Not provided')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Edit profile' }));
  expect(h.onEditProfile).toHaveBeenCalledTimes(1);
});

it('with no trips there is no journey, no next-trip line and no rails', async () => {
  withProfile(full);
  await open();
  expect(screen.queryByTestId('account-journey')).toBeNull();
  expect(screen.queryByText(/^Next stay/)).toBeNull();
  expect(screen.queryByRole('header', { name: 'Your bookings' })).toBeNull();
  expect(screen.queryByRole('header', { name: 'Saved' })).toBeNull();
});

it('shows the journey so far from real trips; a stamp opens its booking', async () => {
  withProfile(full);
  withTrips([booking()], [done]);
  const h = await open();
  expect(screen.getByText('Your journey so far')).toBeTruthy();
  expect(screen.getByText('2 bookings since October 2026')).toBeTruthy();
  expect(screen.getByText('Next stay · The Lagoon House, 22 Jan')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Afro Nation, Dec 2026, done' }));
  expect(h.onOpenBooking).toHaveBeenCalledWith('event', 'e1');
  await fireEvent.press(screen.getByRole('button', { name: 'Next: The Lagoon House, 22 Jan' }));
  expect(h.onOpenBooking).toHaveBeenLastCalledWith('hotel', 'h1');
});

it('Your bookings: big cards open the booking; See all opens the tab', async () => {
  withProfile(full);
  withTrips([booking()], [done]);
  const h = await open();
  // How soon is the tag; the dates are one line.
  expect(screen.getByText('In 28 days')).toBeTruthy();
  expect(screen.getByText('22–29 Jan · 7 nights')).toBeTruthy();
  expect(screen.getByText('Mon 14 Dec · 7:00 pm · Ikoyi, Lagos')).toBeTruthy();
  await fireEvent.press(
    screen.getByRole('button', {
      name: 'Afro Nation, Completed, Mon 14 Dec · 7:00 pm · Ikoyi, Lagos',
    }),
  );
  expect(h.onOpenBooking).toHaveBeenCalledWith('event', 'e1');
  await fireEvent.press(screen.getByRole('button', { name: /^See all \d+, Your bookings$/ }));
  expect(h.onSeeBookings).toHaveBeenCalledTimes(1);
});

it('Saved: a photo opens the listing, the heart unsaves, See all opens the tab', async () => {
  withProfile(full);
  withTrips([], [], [savedItem]);
  const h = await open();
  await fireEvent.press(screen.getByRole('button', { name: 'Ikoyi studio, Ikoyi' }));
  expect(h.onOpenListing).toHaveBeenCalledWith('apartment', 'l1');
  await fireEvent.press(screen.getByRole('button', { name: 'Remove Ikoyi studio from saved' }));
  expect(toggle).toHaveBeenCalledWith(savedItem);
  await fireEvent.press(screen.getByRole('button', { name: /^See all \d+, Saved$/ }));
  expect(h.onSeeSaved).toHaveBeenCalledTimes(1);
});

it('phone and state stack when they don’t fit on one line', async () => {
  withProfile(full);
  await open();
  await fireEvent(screen.getByText('0803 123 4567 · Lagos'), 'textLayout', {
    nativeEvent: { lines: [{}, {}] },
  });
  expect(screen.getByText('0803 123 4567\nLagos')).toBeTruthy();
});

it('an account with no details row says so, with Try again', async () => {
  const refetch = jest.fn(() => Promise.resolve());
  withProfile(null, { refetch });
  await open();
  expect(screen.getByText('Couldn’t load your details')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
  expect(refetch).toHaveBeenCalledTimes(1);
});

it('a missing phone is asked for beside the state', async () => {
  withProfile({ ...full, phone: null });
  await open();
  expect(screen.getByText('Lagos\nAdd your phone number')).toBeTruthy();
});

it('while the details load it says nothing about them', async () => {
  withProfile(null, { loading: true });
  await open();
  expect(screen.getByTestId('account-details-loading')).toBeTruthy();
  expect(screen.queryByText('Your account')).toBeNull();
  expect(screen.queryByText('Couldn’t load your details')).toBeNull();
});

it('the wallet row says what they can spend, and says no amount when it is not known or hidden', async () => {
  withProfile(full);
  withWallet({});
  const h = await open();
  await fireEvent.press(screen.getByRole('button', { name: 'Wallet, ₦30,000' }));
  expect(h.onWallet).toHaveBeenCalledTimes(1);
});

it.each([
  ['not read', null, false],
  ['hidden', {}, true],
  ['not known', { known: null }, false],
  ['locked', { locked: true }, false],
] as const)('the wallet row shows no amount: %s', async (_why, wallet, hidden) => {
  withProfile(full);
  withWallet(wallet);
  useBalanceHidden.setState({ hidden });
  await open();
  expect(screen.getByRole('button', { name: 'Wallet, Refunds and withdrawals' })).toBeTruthy();
  expect(screen.queryByText(/₦/)).toBeNull();
});

it('a vendor has earnings instead of a wallet', async () => {
  withProfile(full);
  withWallet({ vendor: true, known: null });
  await open();
  expect(screen.queryByTestId('account-wallet')).toBeNull();
});
