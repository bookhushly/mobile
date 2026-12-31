import type { QueryClient } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';

import { setFollowing } from '@/features/customer/api/followApi';
import type { FollowDb } from '@/features/customer/api/followDb';
import { fetchWaitlist, joinWaitlist, leaveWaitlist } from '@/features/customer/api/waitlistApi';
import { makeQueryClient, wrapper } from '@/features/customer/hooks/__tests__/customerTestUtils';
import { useListing } from '@/features/customer/hooks/useListing';
import { useReviews } from '@/features/customer/hooks/useReviews';
import { useSaved, type Saved } from '@/features/customer/hooks/useSaved';
import { useSignInPrompt } from '@/features/customer/hooks/useSignInPrompt';
import { eventDetail, type EventDetail } from '@/features/customer/schemas/listings';
import { ListingScreen } from '@/features/customer/screens/ListingScreen';
import { err, ok } from '@/shared/lib/result';

// Phase 5: the waitlist and Follow on the event page, each behind its switch (off in builds).
jest.mock('@/features/customer/hooks/useListing', () => ({
  useListing: jest.fn(),
  useIsTestListing: () => false,
}));
jest.mock('@/features/customer/hooks/useSaved', () => ({ useSaved: jest.fn() }));
jest.mock('@/features/customer/hooks/useProfile', () => ({
  useProfile: () => ({ profile: null }),
}));
jest.mock('@/features/customer/hooks/useReviews', () => ({ useReviews: jest.fn() }));
jest.mock('@/features/customer/hooks/useGeocode', () => ({
  useGeocode: () => ({ point: null, pending: false }),
}));
jest.mock('expo-router', () => ({ useIsFocused: () => true }));
const mockSwitches = { waitlist: false, follow: false };
jest.mock('@/shared/config/features', () => ({
  CHECKOUT_STAYS_ENABLED: false,
  CHECKOUT_EVENTS_ENABLED: true,
  CHECKOUT_PAYMENTS_ENABLED: true,
  get EVENT_WAITLIST_ENABLED() {
    return mockSwitches.waitlist;
  },
  get ORGANISER_FOLLOW_ENABLED() {
    return mockSwitches.follow;
  },
}));
jest.mock('@/shared/api/instance', () => ({ api: {}, clock: { serverNow: () => mockNow } }));
jest.mock('@/shared/platform/storage', () => ({
  plainKv: {
    get: () => Promise.resolve(null),
    set: () => Promise.resolve(),
    delete: () => Promise.resolve(),
  },
}));
jest.mock('@/shared/platform/haptics', () => ({ successHaptic: jest.fn() }));
jest.mock('@/features/customer/api/waitlistApi', () => ({
  fetchWaitlist: jest.fn(),
  joinWaitlist: jest.fn(),
  leaveWaitlist: jest.fn(),
}));
jest.mock('@/features/customer/api/followApi', () => ({ setFollowing: jest.fn() }));
const mockIsFollowing = jest.fn<
  ReturnType<FollowDb['isFollowing']>,
  Parameters<FollowDb['isFollowing']>
>();
jest.mock('@/features/customer/api/followDb', () => ({
  followDb: { isFollowing: (u: string, v: string) => mockIsFollowing(u, v) },
}));
const mockNow = Date.parse('2026-10-13T11:00:00Z');

const mockFetch = jest.mocked(fetchWaitlist);
const mockJoin = jest.mocked(joinWaitlist);
const mockLeave = jest.mocked(leaveWaitlist);
const mockFollow = jest.mocked(setFollowing);
const ID = '0b6f1f4e-2c1a-4f6e-9a39-6f0e7d2b9c11';
const VENDOR = '5d0e7a3c-8f1b-4c2a-9e6d-1a2b3c4d5e6f';

function event(over: Record<string, unknown> = {}): EventDetail {
  return eventDetail.parse({
    id: ID,
    title: 'Afrobeats night',
    location: 'Eko Hotel, Lagos',
    vendor_id: VENDOR,
    vendor_name: 'Eko Live',
    active: true,
    availability: 'available',
    event_date: '2026-10-17T00:00:00',
    event_time: '2026-10-17T18:00:00+00:00',
    ticket_packages: [
      { name: 'Regular', price: 10000, remaining: 0, total: 200 },
      { name: 'VIP', price: 25000, remaining: 0, total: 50 },
    ],
    ...over,
  });
}
const ON_SALE = { ticket_packages: [{ name: 'Regular', price: 10000, remaining: 40, total: 200 }] };

const SAVED: Saved = {
  items: [],
  ready: true,
  loading: false,
  error: false,
  refetch: jest.fn(() => Promise.resolve()),
  isSaved: () => false,
  toggle: jest.fn(() => Promise.resolve('ok' as const)),
  lastRemoved: null,
  undo: jest.fn(() => Promise.resolve(null)),
  dismissUndo: jest.fn(),
  writeError: null,
  clearWriteError: jest.fn(),
};

let qc: QueryClient;
let refetch: jest.Mock;
function show(data: EventDetail) {
  refetch = jest.fn(() => Promise.resolve(undefined));
  jest.mocked(useListing).mockReturnValue({ data, error: false, apiError: null, refetch });
}
const open = (userId = 'u1') =>
  render(
    <ListingScreen
      kind="event"
      id={ID}
      userId={userId}
      onCheckout={jest.fn()}
      onBack={jest.fn()}
      onSignInAgain={jest.fn()}
    />,
    { wrapper: wrapper(qc) },
  );
const footer = () => within(screen.getByTestId('listing-footer'));

beforeEach(() => {
  jest.clearAllMocks();
  Object.assign(mockSwitches, { waitlist: true, follow: true });
  qc = makeQueryClient();
  useSignInPrompt.setState({ reason: null, pendingSave: null });
  jest.mocked(useSaved).mockReturnValue(SAVED);
  jest.mocked(useReviews).mockReturnValue({
    error: null,
    reviews: [],
    total: 0,
    loading: false,
    failed: false,
    retryAfterSec: null,
    hasMore: false,
    loadingMore: false,
    loadMore: jest.fn(),
    refetch: jest.fn(() => Promise.resolve()),
  });
  mockFetch.mockResolvedValue(ok(false));
  mockJoin.mockResolvedValue(ok(true));
  mockLeave.mockResolvedValue(ok(true));
  mockIsFollowing.mockResolvedValue(ok(false));
  mockFollow.mockImplementation((_c, _v, f) => Promise.resolve(ok(f)));
});

describe('waitlist', () => {
  it('switch off: a sold-out event shows only "Sold out", and nothing is asked', async () => {
    mockSwitches.waitlist = false;
    show(event());
    await open();
    expect(screen.queryByTestId('waitlist')).toBeNull();
    expect(footer().getByText('Sold out')).toBeTruthy();
    expect(screen.queryByText('Join the waitlist')).toBeNull();
    expect(mockFetch).not.toHaveBeenCalled();
    expect(mockJoin).not.toHaveBeenCalled();
  });

  it('on sale: no waitlist and no read, the booking button as before', async () => {
    show(event(ON_SALE));
    await open();
    expect(screen.queryByTestId('waitlist')).toBeNull();
    expect(footer().getByText('Get tickets')).toBeTruthy();
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it('sold out: Join takes the button’s place, "Sold out" stays; joining shows the tick and Leave', async () => {
    show(event());
    await open();
    const panel = within(footer().getByTestId('waitlist'));
    expect(panel.getByText('Sold out')).toBeTruthy();
    expect(panel.getByText('We’ll let you know if tickets come back.')).toBeTruthy();
    expect(screen.queryByTestId('listing-book')).toBeNull();
    // Leave never shows before the server says so.
    expect(screen.queryByText('Leave the waitlist')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Join the waitlist' }));
    expect(await screen.findByText('You’re on the waitlist')).toBeTruthy();
    expect(mockJoin).toHaveBeenCalledWith({}, ID);
    await fireEvent.press(screen.getByRole('link', { name: 'Leave the waitlist' }));
    expect(await screen.findByRole('button', { name: 'Join the waitlist' })).toBeTruthy();
    expect(mockLeave).toHaveBeenCalledWith({}, ID);
  });

  it('already on the list (GET): the tick and Leave', async () => {
    mockFetch.mockResolvedValue(ok(true));
    show(event());
    await open();
    expect(await screen.findByText('You’re on the waitlist')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Leave the waitlist' })).toBeTruthy();
  });

  it('a failed GET still offers Join', async () => {
    mockFetch.mockResolvedValue(err({ kind: 'network' }));
    show(event());
    await open();
    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalled();
    });
    expect(screen.getByRole('button', { name: 'Join the waitlist' })).toBeTruthy();
    expect(screen.queryByText('Leave the waitlist')).toBeNull();
  });

  it('signed out: Join opens the sign-in sheet, no request', async () => {
    show(event());
    await open('');
    await fireEvent.press(screen.getByRole('button', { name: 'Join the waitlist' }));
    expect(useSignInPrompt.getState().reason).toBe('waitlist');
    expect(mockFetch).not.toHaveBeenCalled();
    expect(mockJoin).not.toHaveBeenCalled();
  });

  it('409 tickets_available: refetches the listing and says tickets are back (not an error)', async () => {
    mockJoin.mockResolvedValue(err({ kind: 'conflict', code: 'tickets_available' }));
    show(event());
    const fresh = event(ON_SALE);
    refetch.mockImplementation(() => {
      jest
        .mocked(useListing)
        .mockReturnValue({ data: fresh, error: false, apiError: null, refetch });
      return Promise.resolve({ data: fresh, isError: false });
    });
    await open();
    await fireEvent.press(screen.getByRole('button', { name: 'Join the waitlist' }));
    expect(await screen.findByText('Tickets are available again.')).toBeTruthy();
    expect(refetch).toHaveBeenCalled();
    expect(screen.queryByText('Couldn’t join the waitlist. Try again.')).toBeNull();
    // Booking is back where the waitlist was.
    expect(footer().getByText('Get tickets')).toBeTruthy();
  });

  it('409 but the re-read still says sold out: no banner, a neutral try again', async () => {
    mockJoin.mockResolvedValue(err({ kind: 'conflict', code: 'tickets_available' }));
    show(event());
    const same = event();
    refetch.mockImplementation(() => Promise.resolve({ data: same, isError: false }));
    await open();
    await fireEvent.press(screen.getByRole('button', { name: 'Join the waitlist' }));
    expect(await screen.findByText('Couldn’t join the waitlist. Try again.')).toBeTruthy();
    expect(refetch).toHaveBeenCalled();
    expect(screen.queryByText('Tickets are available again.')).toBeNull();
    expect(screen.getByRole('button', { name: 'Join the waitlist' })).toBeTruthy();
  });

  it('409 and the re-read fails: no banner, a neutral try again', async () => {
    mockJoin.mockResolvedValue(err({ kind: 'conflict', code: 'tickets_available' }));
    show(event());
    refetch.mockImplementation(() => Promise.resolve({ data: undefined, isError: true }));
    await open();
    await fireEvent.press(screen.getByRole('button', { name: 'Join the waitlist' }));
    expect(await screen.findByText('Couldn’t join the waitlist. Try again.')).toBeTruthy();
    expect(screen.queryByText('Tickets are available again.')).toBeNull();
  });

  it('404: the event isn’t available any more, Join stays', async () => {
    mockJoin.mockResolvedValue(err({ kind: 'notFound', code: 'not_found' }));
    show(event());
    await open();
    await fireEvent.press(screen.getByRole('button', { name: 'Join the waitlist' }));
    expect(await screen.findByText('This event isn’t available any more.')).toBeTruthy();
    expect(screen.queryByText(/Try again/)).toBeNull();
  });

  it('401 on Leave opens the sign-in sheet; still on the list', async () => {
    mockFetch.mockResolvedValue(ok(true));
    mockLeave.mockResolvedValue(err({ kind: 'auth' }));
    show(event());
    await open();
    await fireEvent.press(await screen.findByRole('link', { name: 'Leave the waitlist' }));
    await waitFor(() => {
      expect(useSignInPrompt.getState().reason).toBe('waitlist');
    });
    expect(screen.getByText('You’re on the waitlist')).toBeTruthy();
  });

  it('a refusal (400) is a stable line with no try again', async () => {
    mockJoin.mockResolvedValue(err({ kind: 'unknown', status: 400, code: 'bad_request' }));
    show(event());
    await open();
    await fireEvent.press(screen.getByRole('button', { name: 'Join the waitlist' }));
    expect(
      await screen.findByText(
        'We can’t add this account to the waitlist. Contact support if this keeps happening.',
      ),
    ).toBeTruthy();
  });

  it('no waitlist copy promises an email', async () => {
    show(event());
    await open();
    expect(JSON.stringify(screen.toJSON())).not.toMatch(/e-?mail/i);
  });

  it('a transient failure is a neutral try again with Join still there', async () => {
    mockJoin.mockResolvedValue(err({ kind: 'rateLimited' }));
    show(event());
    await open();
    await fireEvent.press(screen.getByRole('button', { name: 'Join the waitlist' }));
    expect(await screen.findByText('Couldn’t join the waitlist. Try again.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Join the waitlist' })).toBeTruthy();
  });
});

describe('follow', () => {
  it('switch off: the card has no pill and nothing is read', async () => {
    mockSwitches.follow = false;
    show(event(ON_SALE));
    await open();
    expect(screen.getByTestId('organiser')).toBeTruthy();
    expect(screen.queryByTestId('follow')).toBeNull();
    expect(screen.queryByText('Get told when they post a new event.')).toBeNull();
    expect(mockIsFollowing).not.toHaveBeenCalled();
    expect(mockFollow).not.toHaveBeenCalled();
  });

  it('no vendor id: the plain card', async () => {
    show(event({ ...ON_SALE, vendor_id: null }));
    await open();
    expect(screen.queryByTestId('follow')).toBeNull();
    expect(mockIsFollowing).not.toHaveBeenCalled();
  });

  it('Follow → Following (selected), the hint goes; a tap back unfollows', async () => {
    show(event(ON_SALE));
    await open();
    const follow = await screen.findByRole('button', { name: 'Follow Eko Live' });
    await waitFor(() => {
      expect(follow).toBeEnabled();
    });
    expect(follow).not.toBeSelected();
    expect(screen.getByText('Get told when they post a new event.')).toBeTruthy();
    await fireEvent.press(follow);
    const following = await screen.findByRole('button', { name: 'Following Eko Live' });
    expect(following).toBeSelected();
    expect(mockFollow).toHaveBeenLastCalledWith({}, VENDOR, true);
    expect(screen.queryByText('Get told when they post a new event.')).toBeNull();
    await fireEvent.press(following);
    expect(await screen.findByRole('button', { name: 'Follow Eko Live' })).toBeTruthy();
    expect(mockFollow).toHaveBeenLastCalledWith({}, VENDOR, false);
  });

  it('a failure: neutral line, state unchanged', async () => {
    mockIsFollowing.mockResolvedValue(ok(true));
    mockFollow.mockResolvedValue(err({ kind: 'unavailable', status: 500, code: 'follow_failed' }));
    show(event(ON_SALE));
    await open();
    const following = await screen.findByRole('button', { name: 'Following Eko Live' });
    await fireEvent.press(following);
    expect(await screen.findByText('Couldn’t update. Try again.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Following Eko Live' })).toBeTruthy();
  });

  it('signed out: the sign-in sheet, no read or write', async () => {
    show(event(ON_SALE));
    await open('');
    await fireEvent.press(screen.getByRole('button', { name: 'Follow Eko Live' }));
    expect(useSignInPrompt.getState().reason).toBe('follow');
    expect(mockIsFollowing).not.toHaveBeenCalled();
    expect(mockFollow).not.toHaveBeenCalled();
  });
});
