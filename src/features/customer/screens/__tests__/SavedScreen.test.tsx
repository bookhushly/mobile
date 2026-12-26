import type { QueryClient } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import { savedDb, type SavedInput, type SavedItem } from '@/features/customer/api/savedDb';
import { savedFactsDb } from '@/features/customer/api/savedFactsDb';
import type { BookingLists } from '@/features/customer/hooks/useMyBookings';
import { NOTICE_MS } from '@/features/customer/hooks/useSavedNotices';
import { HOLD_MS } from '@/features/customer/hooks/useSteadyReads';
import { SavedScreen } from '@/features/customer/screens/SavedScreen';
import {
  savedApartmentFacts,
  savedEventFacts,
  savedHotelFacts,
} from '@/features/customer/schemas/savedFacts';
import { err, ok } from '@/shared/lib/result';

import { makeQueryClient, NOON, USER, wrapper } from '../../hooks/__tests__/customerTestUtils';

// The real useSaved over a fake saved_listings table: the screen's writes go through the hook's
// queue, rollback and refetch exactly as on a device.
jest.mock('@/shared/api/instance', () => ({ api: {}, clock: { serverNow: () => mockNow } }));
let mockNow = NOON;
jest.mock('@/shared/supabase/client', () => ({ supabase: { auth: {} } }));
jest.mock('@/features/customer/api/savedDb', () => ({
  savedDb: { list: jest.fn(), save: jest.fn(), unsave: jest.fn(), isSaved: jest.fn() },
}));
jest.mock('@/features/customer/api/savedFactsDb', () => ({
  savedFactsDb: { events: jest.fn(), hotels: jest.fn(), apartments: jest.fn() },
}));
jest.mock('@/features/customer/hooks/useMyBookings', () => ({
  useMyBookings: () => ({
    bookings: mockBookings,
    loading: mockBookingsLoading,
    refetch: mockRefetchBookings,
  }),
}));
jest.mock('@/features/customer/hooks/useProfile', () => ({
  useProfile: () => ({ profile: { name: 'Ada Okafor' } }),
}));
let mockBookings: BookingLists | null = null;
let mockBookingsLoading = false;
let mockFocused = true;
const mockRefetchBookings = jest.fn(() => Promise.resolve());
jest.mock('expo-router', () => ({ useIsFocused: () => mockFocused }));

const HOTEL: SavedInput = {
  listingId: 'h1',
  kind: 'hotel',
  title: 'Harbour Suites',
  image: 'https://img.example/h1.jpg',
  location: 'Ikeja, Lagos',
};
const APARTMENT: SavedInput = {
  listingId: 'a1',
  kind: 'apartment',
  title: 'Lekki loft',
  image: null,
  location: 'Lekki, Lagos',
};
const EVENT: SavedInput = {
  listingId: 'e1',
  kind: 'event',
  title: 'Afrobeats night',
  image: null,
  location: 'Eko Hotel',
};
const same = (a: SavedInput, b: SavedInput) => a.kind === b.kind && a.listingId === b.listingId;

// The server's rows, newest first.
let rows: SavedItem[];
const row = (s: SavedInput, createdAt: string): SavedItem => ({
  ...s,
  id: `id-${s.listingId}`,
  createdAt,
});

type Db = typeof savedDb;
let list: jest.SpiedFunction<Db['list']>;
let save: jest.SpiedFunction<Db['save']>;
let unsave: jest.SpiedFunction<Db['unsave']>;
let qc: QueryClient;
function props() {
  return {
    userId: USER,
    onOpenListing: jest.fn(),
    onBrowse: jest.fn(),
    onBrowseCategory: jest.fn(),
    onSignInAgain: jest.fn(),
  };
}
async function show(p = props()) {
  await render(<SavedScreen {...p} />, { wrapper: wrapper(qc) });
  await waitFor(() => {
    expect(screen.queryByLabelText('Loading')).toBeNull();
  });
  return p;
}
// Lets the writes, refetches and list batching finish; well short of the banners' timeouts.
async function settle() {
  await act(async () => {
    await jest.advanceTimersByTimeAsync(100);
  });
}

beforeEach(() => {
  // Fake timers: FlatList's cell-batching timer otherwise fires between act() scopes.
  jest.useFakeTimers();
  jest.clearAllMocks();
  jest.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockResolvedValue(false);
  qc = makeQueryClient();
  rows = [
    row(HOTEL, '2026-10-12T12:00:00.000Z'),
    row(APARTMENT, '2026-10-12T11:00:00.000Z'),
    row(EVENT, '2026-10-12T10:00:00.000Z'),
  ];
  list = jest.spyOn(savedDb, 'list').mockImplementation(() => Promise.resolve(ok([...rows])));
  save = jest.spyOn(savedDb, 'save').mockImplementation((_u, s) => {
    if (!rows.some((r) => same(r, s))) rows = [row(s, '2026-10-13T11:00:00.000Z'), ...rows];
    return Promise.resolve(ok(undefined));
  });
  mockBookings = { today: [], upcoming: [], past: [] };
  mockBookingsLoading = false;
  mockFocused = true;
  mockNow = NOON;
  // Listed today: whatever was asked for, unless a test says otherwise.
  jest.spyOn(savedFactsDb, 'events').mockImplementation((ids) =>
    Promise.resolve(
      ok({
        asked: new Set(ids),
        rows: new Map(
          ids.map((id) => [
            id,
            savedEventFacts.parse({
              id,
              title: 'Afrobeats night',
              location: 'Eko Hotel, Lagos',
              price: 15000,
              event_date: '2026-10-25T00:00:00',
              event_time: '2026-10-25T19:00:00+00:00',
              active: true,
              availability: 'available',
              total_tickets: 500,
              remaining_tickets: 400,
            }),
          ]),
        ),
      }),
    ),
  );
  jest.spyOn(savedFactsDb, 'hotels').mockImplementation((ids) =>
    Promise.resolve(
      ok({
        asked: new Set(ids),
        rows: new Map(
          ids.map((id) => [
            id,
            savedHotelFacts.parse({ id, city: 'Ikeja', min_room_price: 60000 }),
          ]),
        ),
      }),
    ),
  );
  jest.spyOn(savedFactsDb, 'apartments').mockImplementation((ids) =>
    Promise.resolve(
      ok({
        asked: new Set(ids),
        rows: new Map(
          ids.map((id) => [
            id,
            savedApartmentFacts.parse({ id, area: 'Lekki', price_per_night: 45000 }),
          ]),
        ),
      }),
    ),
  );
  unsave = jest.spyOn(savedDb, 'unsave').mockImplementation((_u, k) => {
    rows = rows.filter((r) => !(r.kind === k.kind && r.listingId === k.listingId));
    return Promise.resolve(ok(undefined));
  });
});
afterEach(() => {
  qc.clear();
  jest.useRealTimers();
});

it('leads with the next saved event, said to the person, then places to stay', async () => {
  const p = await show();
  const lead = within(screen.getByTestId('saved-lead'));
  expect(lead.getByText('Ada, Afrobeats night is in 12 days')).toBeTruthy();
  expect(lead.getByText('You saved it yesterday. Tickets still available.')).toBeTruthy();
  expect(lead.getByLabelText('When, Sun 25 Oct, 8:00 pm')).toBeTruthy();
  expect(lead.getByLabelText('Tickets, 15,000 naira, Eko Hotel, Lagos')).toBeTruthy();
  await fireEvent.press(lead.getByRole('button', { name: 'Get tickets' }));
  expect(p.onOpenListing).toHaveBeenCalledWith('event', 'e1');

  expect(screen.getByRole('header', { name: 'Places you’d like to stay' })).toBeTruthy();
  expect(screen.getByText('From ₦60,000 a night')).toBeTruthy();
  await fireEvent.press(
    screen.getByRole('button', {
      name: 'Lekki loft, Lekki · saved yesterday, 45,000 naira a night',
    }),
  );
  expect(p.onOpenListing).toHaveBeenCalledWith('apartment', 'a1');
  expect(screen.queryByText('Events you saved')).toBeNull();
});

it('shows a saved event that falls during a booked stay, and which night it is', async () => {
  rows = [
    row(EVENT, '2026-10-12T10:00:00.000Z'),
    row({ ...EVENT, listingId: 'e2' }, '2026-10-12T09:00:00.000Z'),
  ];
  mockBookings = {
    today: [],
    past: [],
    upcoming: [
      {
        kind: 'hotel',
        id: 'b1',
        title: 'The Lagoon House',
        place: 'Ikoyi, Lagos',
        start: '2026-10-24',
        end: '2026-10-28',
        time: null,
        status: 'Confirmed',
        tone: 'success',
        paid: true,
        pending: false,
        when: 'upcoming',
        next: '',
        imageUrl: null,
        createdAt: null,
      },
    ],
  };
  await show();
  expect(screen.getByRole('header', { name: 'While you’re in Lagos' })).toBeTruthy();
  expect(screen.getByText('You’re at The Lagoon House, 24 to 28 October')).toBeTruthy();
  expect(screen.getByText('Night 2 of your stay')).toBeTruthy();
});

it('a listing that closed offers only Remove, and it can be undone', async () => {
  jest
    .spyOn(savedFactsDb, 'hotels')
    .mockResolvedValue(ok({ asked: new Set(['h1']), rows: new Map() }));
  await show();
  expect(screen.getByText('This listing isn’t available right now')).toBeTruthy();
  expect(screen.queryByRole('button', { name: /^Harbour Suites/ })).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Remove Harbour Suites from saved' }));
  expect(unsave).toHaveBeenCalledWith(USER, HOTEL);
  expect(screen.getByText('Removed Harbour Suites from saved.')).toBeTruthy();
});

it('when prices can’t be read, the list still shows and nothing is called closed', async () => {
  jest.spyOn(savedFactsDb, 'hotels').mockResolvedValue(err({ kind: 'network' }));
  await show();
  expect(screen.getByText('Harbour Suites')).toBeTruthy();
  expect(screen.getByText('Ikeja, Lagos · saved yesterday')).toBeTruthy();
  expect(screen.queryByText('This listing isn’t available right now')).toBeNull();
});

describe('nothing moves once the list can be tapped', () => {
  const hold = () =>
    act(async () => {
      await jest.advanceTimersByTimeAsync(HOLD_MS);
    });
  async function late() {
    mockBookings = null;
    mockBookingsLoading = true;
    const p = props();
    const { rerender } = await render(<SavedScreen {...p} />, { wrapper: wrapper(qc) });
    await settle();
    expect(screen.queryByText('Harbour Suites')).toBeNull();
    await hold();
    expect(screen.getByText('Harbour Suites')).toBeTruthy();
    expect(screen.queryByTestId('saved-lead')).toBeNull();
    const again = () => rerender(<SavedScreen {...p} />);
    // The bookings answer after the list was shown.
    mockBookings = { today: [], upcoming: [], past: [] };
    mockBookingsLoading = false;
    await again();
    expect(screen.queryByTestId('saved-lead')).toBeNull();
    return again;
  }

  it('slow bookings: the list shows without a lead until the next visit', async () => {
    const again = await late();
    mockFocused = false;
    await again();
    mockFocused = true;
    await again();
    expect(screen.getByTestId('saved-lead')).toBeTruthy();
  });

  it('slow bookings: a refresh brings the lead', async () => {
    await late();
    await pullToRefresh();
    await settle();
    expect(screen.getByTestId('saved-lead')).toBeTruthy();
  });

  it('slow prices don’t change or reorder the rows already shown', async () => {
    let answer: () => void = () => undefined;
    const real = await savedFactsDb.events(['e1']);
    jest.spyOn(savedFactsDb, 'events').mockReturnValue(
      new Promise((resolve) => {
        answer = () => {
          resolve(real);
        };
      }),
    );
    const p = props();
    await render(<SavedScreen {...p} />, { wrapper: wrapper(qc) });
    await settle();
    await hold();
    expect(screen.getByText('Eko Hotel · saved yesterday')).toBeTruthy();
    await act(async () => {
      answer();
      await jest.advanceTimersByTimeAsync(100);
    });
    expect(screen.getByText('Eko Hotel · saved yesterday')).toBeTruthy();
    expect(screen.queryByTestId('saved-lead')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: /^Harbour Suites/ }));
    expect(p.onOpenListing).toHaveBeenCalledWith('hotel', 'h1');
  });
});

it('bookings that can’t be read: the lead doesn’t sell the event', async () => {
  mockBookings = null;
  await show();
  const lead = within(screen.getByTestId('saved-lead'));
  expect(lead.getByRole('button', { name: 'See the event' })).toBeTruthy();
  expect(lead.queryByRole('button', { name: 'Get tickets' })).toBeNull();
});

it('the words follow the clock with the page open', async () => {
  await show();
  expect(screen.getByText('Ada, Afrobeats night is in 12 days')).toBeTruthy();
  mockNow = NOON + 24 * 60 * 60 * 1000;
  await act(async () => {
    await jest.advanceTimersByTimeAsync(60_000);
  });
  expect(screen.getByText('Ada, Afrobeats night is in 11 days')).toBeTruthy();
});

it('removing one keeps the other prices, even when the new read fails', async () => {
  rows = [
    row(HOTEL, '2026-10-12T12:00:00.000Z'),
    row({ ...HOTEL, listingId: 'h2', title: 'Marina Inn' }, '2026-10-12T11:00:00.000Z'),
    row(EVENT, '2026-10-12T10:00:00.000Z'),
  ];
  await show();
  expect(screen.getAllByText('From ₦60,000 a night')).toHaveLength(2);
  jest.spyOn(savedFactsDb, 'hotels').mockResolvedValue(err({ kind: 'network' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Remove Harbour Suites from saved' }));
  await settle();
  expect(screen.getAllByText('From ₦60,000 a night')).toHaveLength(1);
  expect(screen.getByTestId('saved-lead')).toBeTruthy();
});

it('an ended event is a button of its own, beside a Remove that says what it removes', async () => {
  jest.spyOn(savedFactsDb, 'events').mockResolvedValue(
    ok({
      asked: new Set(['e1']),
      rows: new Map([
        [
          'e1',
          savedEventFacts.parse({
            id: 'e1',
            title: 'Afrobeats night',
            event_date: '2026-10-01T00:00:00',
          }),
        ],
      ]),
    }),
  );
  const p = await show();
  await fireEvent.press(
    screen.getByRole('button', { name: 'Afrobeats night, This event has ended' }),
  );
  expect(p.onOpenListing).toHaveBeenCalledWith('event', 'e1');
  expect(screen.getByRole('button', { name: 'Remove Afrobeats night from saved' })).toBeTruthy();
});

it('an event with no price still says where it is', async () => {
  jest.spyOn(savedFactsDb, 'events').mockResolvedValue(
    ok({
      asked: new Set(['e1']),
      rows: new Map([
        [
          'e1',
          savedEventFacts.parse({
            id: 'e1',
            title: 'Afrobeats night',
            location: 'Eko Hotel, Lagos',
            event_date: '2026-10-25T00:00:00',
            active: true,
            availability: 'available',
          }),
        ],
      ]),
    }),
  );
  await show();
  expect(screen.getByLabelText('Where, Eko Hotel, Lagos')).toBeTruthy();
});

it('a long list opens ten at a time', async () => {
  rows = Array.from({ length: 13 }, (_, i) =>
    row(
      { ...APARTMENT, listingId: `a${String(i)}`, title: `Flat ${String(i)}` },
      '2026-10-12T11:00:00.000Z',
    ),
  );
  await show();
  // One leads, ten are listed.
  expect(screen.queryByText('Flat 11')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Show more' }));
  expect(screen.getByText('Flat 12')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Show more' })).toBeNull();
});

it('the heart unsaves with Undo, and Undo saves the same snapshot again', async () => {
  await show();
  await fireEvent.press(screen.getByRole('button', { name: 'Remove Harbour Suites from saved' }));
  expect(screen.queryByText('Harbour Suites')).toBeNull();
  expect(screen.getByText('Removed Harbour Suites from saved.')).toBeTruthy();
  expect(unsave).toHaveBeenCalledWith(USER, HOTEL);

  await fireEvent.press(within(screen.getByTestId('saved-undo')).getByRole('button'));
  await settle();
  expect(save).toHaveBeenCalledWith(USER, { ...HOTEL, createdAt: '2026-10-12T12:00:00.000Z' });
  expect(screen.getByText('Harbour Suites')).toBeTruthy();
  expect(screen.queryByTestId('saved-undo')).toBeNull();
});

it('the Undo banner goes after a while', async () => {
  await show();
  await fireEvent.press(screen.getByRole('button', { name: 'Remove Lekki loft from saved' }));
  expect(screen.getByTestId('saved-undo')).toBeTruthy();
  await act(async () => {
    await jest.advanceTimersByTimeAsync(NOTICE_MS);
  });
  expect(screen.queryByTestId('saved-undo')).toBeNull();
  expect(screen.queryByText('Lekki loft')).toBeNull();
});

// Review Focus 4: Undo's save lands but its response is lost. The app never answers that with
// an unsave (a toggle would): the list refetches and shows the server's truth.
it('a retry after a lost response never unsaves', async () => {
  await show();
  await fireEvent.press(screen.getByRole('button', { name: 'Remove Harbour Suites from saved' }));
  await settle();
  save.mockImplementationOnce((_u, s) => {
    rows = [row(s, '2026-10-13T11:00:00.000Z'), ...rows];
    return Promise.resolve(err({ kind: 'network' }));
  });
  await fireEvent.press(within(screen.getByTestId('saved-undo')).getByRole('button'));
  await settle();
  expect(screen.getByText('Couldn’t save — check your connection and try again.')).toBeTruthy();
  await waitFor(() => {
    expect(screen.getByText('Harbour Suites')).toBeTruthy();
  });
  expect(unsave).toHaveBeenCalledTimes(1);

  await pullToRefresh();
  await settle();
  expect(screen.getByText('Harbour Suites')).toBeTruthy();
  expect(screen.queryByTestId('saved-transient')).toBeNull();
  expect(unsave).toHaveBeenCalledTimes(1);
  expect(save).toHaveBeenCalledTimes(1);
});

it('a stale session puts the card back and offers Sign in again', async () => {
  unsave.mockResolvedValueOnce(err({ kind: 'staleSession' }));
  const p = await show();
  await fireEvent.press(screen.getByRole('button', { name: 'Remove Harbour Suites from saved' }));
  await settle();
  expect(screen.getByText('Harbour Suites')).toBeTruthy();
  expect(screen.getByText('Couldn’t save. Sign in again if this keeps happening.')).toBeTruthy();
  expect(screen.queryByTestId('saved-undo')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Sign in again' }));
  expect(p.onSignInAgain).toHaveBeenCalled();
});

it('nothing saved: says how to save, with Browse', async () => {
  rows = [];
  const p = await show();
  expect(screen.getByText('Nothing saved yet')).toBeTruthy();
  expect(screen.getByText('Tap the heart on anything you like to keep it here')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Find something to save' }));
  expect(p.onBrowse).toHaveBeenCalled();
  await fireEvent.press(screen.getByRole('button', { name: 'Events' }));
  expect(p.onBrowseCategory).toHaveBeenCalledWith('events');
});

it('unsaving the last one still offers Undo', async () => {
  rows = [row(HOTEL, '2026-10-12T12:00:00.000Z')];
  await show();
  await fireEvent.press(screen.getByRole('button', { name: 'Remove Harbour Suites from saved' }));
  expect(screen.getByText('Nothing saved yet')).toBeTruthy();
  expect(screen.getByTestId('saved-undo')).toBeTruthy();
});

it('pull to refresh picks up a save from another device', async () => {
  await show();
  rows = [row({ ...HOTEL, listingId: 'h2', title: 'Ocean Bay' }, '2026-10-13T09:00:00.000Z')];
  await pullToRefresh();
  await settle();
  // The only one saved, so it leads.
  expect(screen.getByText('Ada, still thinking about Ocean Bay?')).toBeTruthy();
  expect(mockRefetchBookings).toHaveBeenCalled();
  expect(screen.queryByText('Lekki loft')).toBeNull();
});

it('a failed load says so and offers Try again', async () => {
  list.mockResolvedValueOnce(err({ kind: 'network' }));
  await show();
  expect(screen.getByText('Your saved list is safe')).toBeTruthy();
  expect(screen.queryByText('Nothing saved yet')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
  await settle();
  expect(screen.getByText('Harbour Suites')).toBeTruthy();
});

async function pullToRefresh() {
  const control: unknown = screen.getByTestId('screen-scroll').props.refreshControl;
  const onRefresh: unknown =
    typeof control === 'object' && control !== null
      ? Reflect.get(Reflect.get(control, 'props') ?? {}, 'onRefresh')
      : undefined;
  if (typeof onRefresh !== 'function') throw new Error('no RefreshControl');
  await act(async () => {
    Reflect.apply(onRefresh, undefined, []);
    await Promise.resolve();
  });
}
