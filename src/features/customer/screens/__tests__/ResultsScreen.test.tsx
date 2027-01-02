import { fireEvent, render, screen, within } from '@testing-library/react-native';

import type { Filters } from '@/features/customer/domain/discover';
import type { ResultsQuery } from '@/features/customer/domain/routeParams';
import { useListings, useListingsRail, type Listings } from '@/features/customer/hooks/useListings';
import { useSaved, type Saved } from '@/features/customer/hooks/useSaved';
import type { EventItem, HotelItem } from '@/features/customer/schemas/listings';
import { ResultsScreen } from '@/features/customer/screens/ResultsScreen';
import type { ApiError } from '@/shared/lib/errors';

// Factories, not automocks: an automock loads the real module (supabase → native storage).
jest.mock('@/features/customer/hooks/useSaved', () => ({ useSaved: jest.fn() }));
jest.mock('@/features/customer/hooks/useListings', () => ({
  useListings: jest.fn(),
  // The filter sheet's live count ("Show 12 hotels").
  useListingsRail: jest.fn(() => ({
    items: [],
    totalCount: 12,
    loading: false,
    failed: false,
    error: null,
    retryAfterSec: null,
    refetch: jest.fn(),
  })),
}));
jest.mock('expo-router', () => ({ useIsFocused: () => true }));
jest.mock('@/shared/api/instance', () => ({ clock: { serverNow: () => mockNow } }));
const mockNow = Date.parse('2026-10-13T11:00:00Z');

const mockSaved = jest.mocked(useSaved);
const mockListings = jest.mocked(useListings);
const mockRail = jest.mocked(useListingsRail);
/** Every rail (the sheet's live count, the closest-match rails) answers with these. */
function railReturns(items: HotelItem[], totalCount: number | null, only?: string) {
  mockRail.mockImplementation((cat) => ({
    items: only === undefined || cat === only ? items : [],
    totalCount,
    loading: false,
    failed: false,
    error: null,
    retryAfterSec: null,
    refetch: jest.fn(),
  }));
}
afterEach(() => {
  railReturns([], 12);
});

const hotel = (id: string, title: string): HotelItem => ({
  id,
  title,
  location: 'Ikeja, Lagos',
  price: 45000,
  media_urls: null,
  city: 'Ikeja',
  state: 'Lagos',
  avg_rating: null,
  review_count: 0,
  breakfast_offered: null,
  generator_available: null,
});
const EVENT: EventItem = {
  id: 'e1',
  title: 'Afrobeats night',
  location: 'Eko Hotel',
  price: 5000,
  media_urls: null,
  vendor_name: null,
  event_date: '2026-10-17T00:00:00',
  event_time: null,
  low_stock_threshold: null,
};

type AnyListings = Listings<HotelItem | EventItem>;
function listings(items: AnyListings['items'], over: Partial<AnyListings> = {}): AnyListings {
  return {
    items,
    totalCount: null,
    loading: false,
    failed: false,
    error: null,
    retryAfterSec: null,
    hasMore: false,
    loadingMore: false,
    loadMore: jest.fn(),
    refetch: jest.fn(() => Promise.resolve()),
    ...over,
  };
}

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

const RATE_LIMITED: ApiError = { kind: 'rateLimited', retryAfterSec: 30 };
let current: AnyListings;

function props(query: Partial<ResultsQuery> = {}) {
  return {
    userId: 'u1',
    query: { category: 'hotels' as const, q: '', state: 'Lagos', ...query },
    onBack: jest.fn(),
    onOpenListing: jest.fn(),
    onChangeSearch: jest.fn(),
    onSignInAgain: jest.fn(),
  };
}
const lastFilters = (): Filters | undefined => mockListings.mock.lastCall?.[2];

beforeEach(() => {
  // Fake timers: FlatList's cell-batching timer otherwise fires between act() scopes.
  jest.useFakeTimers();
  jest.clearAllMocks();
  current = listings([hotel('h1', 'Harbour Suites'), hotel('h2', 'Bay Lodge')]);
  mockListings.mockImplementation(() => current);
  mockSaved.mockReturnValue(SAVED);
});
afterEach(() => {
  jest.useRealTimers();
});

it('shows the query, the rows and the count only when the route sent one', async () => {
  const p = props({ q: 'Ikeja' });
  const view = await render(<ResultsScreen {...p} />);
  expect(screen.getByRole('header', { name: 'Hotels · “Ikeja” · Lagos' })).toBeTruthy();
  expect(mockListings).toHaveBeenCalledWith(
    'hotels',
    { q: 'Ikeja', state: 'Lagos' },
    { sort: 'newest' },
  );
  expect(screen.queryByTestId('results-count')).toBeNull();
  current = listings(current.items, { totalCount: 1170 });
  await view.rerender(<ResultsScreen {...p} />);
  expect(screen.getByTestId('results-count')).toHaveTextContent('· 1,170 results');
  await fireEvent.press(screen.getByRole('button', { name: /^Bay Lodge/ }));
  expect(p.onOpenListing).toHaveBeenCalledWith('hotel', 'h2');
});

it('"Go out this weekend" opens with the weekend filter on', async () => {
  await render(<ResultsScreen {...props({ category: 'events', when: 'weekend' })} />);
  expect(lastFilters()).toEqual({ sort: 'newest', eventDate: 'weekend' });
});

it('loads the next page at the end, with a spinner while it loads', async () => {
  current = listings(current.items, { hasMore: true });
  const view = await render(<ResultsScreen {...props()} />);
  await fireEvent(screen.getByTestId('results-list'), 'endReached');
  expect(current.loadMore).toHaveBeenCalledTimes(1);
  current = listings(current.items, { hasMore: true, loadingMore: true });
  await view.rerender(<ResultsScreen {...props()} />);
  expect(screen.getByLabelText('Loading more')).toBeTruthy();
});

it('a 429 keeps the rows; Load more comes back after retry_after', async () => {
  const items = current.items;
  current = listings(items, { hasMore: true, error: RATE_LIMITED, retryAfterSec: 30 });
  const view = await render(<ResultsScreen {...props()} />);
  expect(screen.getByText('Harbour Suites')).toBeTruthy();
  const footer = () => within(screen.getByTestId('load-more'));
  expect(footer().getByText('Lots of searches right now. Try again in a moment.')).toBeTruthy();
  expect(footer().getByRole('button', { name: 'Load more' })).toBeDisabled();
  // No automatic retry from scrolling after a failure.
  await fireEvent(screen.getByTestId('results-list'), 'endReached');
  expect(current.loadMore).not.toHaveBeenCalled();

  current = listings(items, { hasMore: true, error: RATE_LIMITED, retryAfterSec: null });
  await view.rerender(<ResultsScreen {...props()} />);
  await fireEvent.press(footer().getByRole('button', { name: 'Load more' }));
  expect(current.loadMore).toHaveBeenCalledTimes(1);
});

it('a failed first page is a neutral error with Try again', async () => {
  current = listings([], { failed: true, error: { kind: 'network' } });
  await render(<ResultsScreen {...props()} />);
  expect(screen.getByText('Couldn’t load results')).toBeTruthy();
  expect(screen.getByText('Check your connection and try again.')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
  expect(current.refetch).toHaveBeenCalled();
});

it('a server-side failure never says to check the connection (U7)', async () => {
  current = listings([], { failed: true, error: { kind: 'unavailable', status: 503 } });
  await render(<ResultsScreen {...props()} />);
  expect(screen.getByText('Try again in a moment.')).toBeTruthy();
  expect(screen.queryByText(/connection/)).toBeNull();
});

it('nothing matches: says so and shows what is closest, never a dead end', async () => {
  current = listings([]);
  railReturns([hotel('h9', 'Garden City Suites')], 1);
  const p = props();
  await render(<ResultsScreen {...p} />);
  const near = within(screen.getByTestId('near-matches'));
  expect(near.getByText('No exact matches')).toBeTruthy();
  expect(near.getByText('No hotels in Lagos yet. Here’s what’s closest.')).toBeTruthy();
  // No filters on: nothing to remove.
  expect(near.queryByRole('button', { name: /, filter$/ })).toBeNull();
  expect(near.getByRole('header', { name: 'Closest matches' })).toBeTruthy();
  expect(near.getByText('Garden City Suites')).toBeTruthy();
});

// Coordinator ruling 2026-12-21 (Results never dead-ends): nothing at all in the place → the closest
// elsewhere, then Change search; a failure is "try again", never "nothing".
describe('closest elsewhere', () => {
  const ABUJA: HotelItem = { ...hotel('h5', 'Garki Suites'), city: 'Garki', state: 'FCT' };
  const answer = (
    items: HotelItem[],
    over: { failed?: boolean; loading?: boolean; refetch?: jest.Mock } = {},
  ) => ({
    items,
    totalCount: items.length,
    loading: over.loading ?? false,
    failed: over.failed ?? false,
    error: over.failed === true ? { kind: 'network' as const } : null,
    retryAfterSec: null,
    refetch: over.refetch ?? jest.fn(),
  });
  // The closest search in Lagos finds nothing; without the place it answers `elsewhere`.
  const closestBy = (elsewhere: ReturnType<typeof answer>) => {
    mockRail.mockImplementation((_cat, where, f) =>
      f.match === 'closest' && where.state === undefined ? elsewhere : answer([]),
    );
  };

  it('asks once more without the place and shows those, each with its own place', async () => {
    current = listings([]);
    closestBy(answer([ABUJA]));
    await render(<ResultsScreen {...props()} />);
    expect(mockRail).toHaveBeenCalledWith(
      'hotels',
      { q: '' },
      { sort: 'newest', match: 'closest' },
      { enabled: true },
    );
    const near = within(screen.getByTestId('near-matches'));
    // Review round 1: the note says it; the heading stays short.
    expect(near.getByText('No hotels in Lagos yet. Here’s what’s closest elsewhere.')).toBeTruthy();
    expect(near.getByRole('header', { name: 'Closest elsewhere' })).toBeTruthy();
    expect(near.getByText('Garki Suites')).toBeTruthy();
    expect(near.getByText('Garki, FCT')).toBeTruthy();
    expect(near.queryByRole('button', { name: 'Change search' })).toBeNull();
  });

  it('while the wider search loads: the rail skeleton, no pills, no Change search', async () => {
    current = listings([]);
    closestBy(answer([], { loading: true }));
    await render(<ResultsScreen {...props()} />);
    const near = within(screen.getByTestId('near-matches'));
    expect(near.getByRole('header', { name: 'Closest elsewhere' })).toBeTruthy();
    expect(near.getByLabelText('Loading')).toBeTruthy();
    expect(near.queryByRole('button', { name: 'Change search' })).toBeNull();
  });

  it('nothing elsewhere either: Change search is the way out', async () => {
    current = listings([]);
    closestBy(answer([]));
    const p = props();
    await render(<ResultsScreen {...p} />);
    const near = within(screen.getByTestId('near-matches'));
    expect(near.queryByRole('header', { name: /Closest elsewhere/ })).toBeNull();
    await fireEvent.press(near.getByRole('button', { name: 'Change search' }));
    expect(p.onChangeSearch).toHaveBeenCalled();
  });

  it('the wider search failed: try again, never "nothing"', async () => {
    current = listings([]);
    const refetch = jest.fn();
    closestBy(answer([], { failed: true, refetch }));
    await render(<ResultsScreen {...props()} />);
    const near = within(screen.getByTestId('near-matches'));
    expect(near.queryByRole('button', { name: 'Change search' })).toBeNull();
    await fireEvent.press(near.getByRole('button', { name: 'Try again' }));
    expect(refetch).toHaveBeenCalled();
  });

  it('a search without a place never widens: Change search', async () => {
    current = listings([]);
    mockRail.mockImplementation(() => answer([]));
    const p = { ...props(), query: { category: 'hotels' as const, q: 'jazz' } };
    await render(<ResultsScreen {...p} />);
    const widened = mockRail.mock.calls.filter(([, , f, o]) => f.match === 'closest' && o?.enabled);
    expect(widened).toEqual([]);
    expect(
      within(screen.getByTestId('near-matches')).getByRole('button', { name: 'Change search' }),
    ).toBeTruthy();
  });
});

// Web PR 270: one request, the same search plus match=closest; each card says what it lacks.
describe('closest match', () => {
  const withBreakfastAndPool = async () => {
    await fireEvent.press(screen.getByRole('button', { name: 'Filters' }));
    const sheet = within(screen.getByTestId('filters-sheet'));
    await fireEvent.press(sheet.getByRole('checkbox', { name: 'Breakfast included' }));
    await fireEvent.press(sheet.getByRole('checkbox', { name: 'Pool' }));
    await fireEvent.press(sheet.getByTestId('filters-show'));
  };

  it('asks once, with the same filters and match=closest', async () => {
    current = listings([]);
    await render(<ResultsScreen {...props()} />);
    await withBreakfastAndPool();
    expect(mockRail).toHaveBeenCalledWith(
      'hotels',
      { q: '', state: 'Lagos' },
      { sort: 'newest', breakfastIncluded: true, amenities: ['waves'], match: 'closest' },
    );
    const closestCalls = mockRail.mock.calls.filter(([, , f]) => f.match === 'closest');
    expect(new Set(closestCalls.map(([c]) => c))).toEqual(new Set(['hotels']));
  });

  it('cards say what they lack; pills offer the filters missed most', async () => {
    current = listings([]);
    railReturns(
      [
        { ...hotel('h7', 'Palm House'), match_score: 1, unmet: ['amenities'] },
        { ...hotel('h8', 'Bay Lodge'), match_score: 0, unmet: ['amenities', 'breakfast_offered'] },
        { ...hotel('h6', 'Odd one'), match_score: 0, unmet: ['city', 'something_new'] },
      ],
      3,
    );
    await render(<ResultsScreen {...props()} />);
    await withBreakfastAndPool();
    const near = within(screen.getByTestId('near-matches'));
    expect(near.getByText('Doesn’t have: Pool')).toBeTruthy();
    expect(near.getByText('Doesn’t have: Breakfast included, Pool')).toBeTruthy();
    // Unknown keys are never shown raw (the rail renders its first cards; the domain covers order).
    expect(near.queryByText(/city|something_new/)).toBeNull();
    const pills = near.getAllByRole('button', { name: /, filter$/ });
    expect(pills).toHaveLength(2);
    expect(pills[0]).toBe(near.getByRole('button', { name: 'Remove Pool, filter' }));
    expect(pills[1]).toBe(near.getByRole('button', { name: 'Remove Breakfast included, filter' }));
    await fireEvent.press(near.getByRole('button', { name: 'Remove Pool, filter' }));
    expect(lastFilters()).toEqual({ sort: 'newest', breakfastIncluded: true });
  });

  it('no Remove pills until the closest have loaded; the rail skeleton meanwhile', async () => {
    current = listings([]);
    mockRail.mockImplementation(() => ({
      items: [],
      totalCount: null,
      loading: true,
      failed: false,
      error: null,
      retryAfterSec: null,
      refetch: jest.fn(),
    }));
    await render(<ResultsScreen {...props()} />);
    await withBreakfastAndPool();
    const near = within(screen.getByTestId('near-matches'));
    expect(near.queryByRole('button', { name: /, filter$/ })).toBeNull();
    expect(near.getByRole('header', { name: 'Closest matches' })).toBeTruthy();
    expect(near.getByLabelText('Loading')).toBeTruthy();
  });

  it('a listing elsewhere in the state says "Not in {city}"', async () => {
    current = listings([]);
    railReturns([{ ...hotel('h7', 'Palm House'), unmet: ['city'] }], 1);
    await render(<ResultsScreen {...props({ city: 'Ikeja' })} />);
    expect(within(screen.getByTestId('near-matches')).getByText('Not in Ikeja')).toBeTruthy();
  });

  it('an event day searched: the closest never imply the listing is free then', async () => {
    current = listings([]);
    mockRail.mockImplementation(() => ({
      items: [{ ...EVENT, id: 'e7', title: 'Comedy night', unmet: ['event_date'] }],
      totalCount: 1,
      loading: false,
      failed: false,
      error: null,
      retryAfterSec: null,
      refetch: jest.fn(),
    }));
    await render(<ResultsScreen {...props({ category: 'events' })} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Filters' }));
    const sheet = within(screen.getByTestId('filters-sheet'));
    await fireEvent.press(sheet.getByRole('radio', { name: 'Today' }));
    await fireEvent.press(sheet.getByRole('button', { name: 'Show results' }));
    const near = within(screen.getByTestId('near-matches'));
    expect(near.getByText('Check your dates on the listing')).toBeTruthy();
    expect(near.getByText('Not on: Today')).toBeTruthy();
  });
});

it('filters apply only on Show results, and the button counts them', async () => {
  await render(<ResultsScreen {...props()} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Filters' }));
  const sheet = within(screen.getByTestId('filters-sheet'));
  await fireEvent.press(sheet.getByRole('checkbox', { name: 'Breakfast included' }));
  await fireEvent.press(sheet.getByRole('radio', { name: '4+' }));
  await fireEvent.changeText(sheet.getByLabelText('Minimum (₦)'), '20000');
  // Shown grouped; kept as a whole number.
  expect(sheet.getByLabelText('Minimum (₦)')).toHaveDisplayValue('20,000');
  // Nothing applies while choosing.
  expect(lastFilters()).toEqual({ sort: 'newest' });
  await fireEvent.press(sheet.getByRole('button', { name: 'Show results' }));
  expect(lastFilters()).toEqual({
    sort: 'newest',
    minRating: 4,
    breakfastIncluded: true,
    priceMin: 20000,
  });
  // The sort isn't counted: its own pill shows it. The count is drawn on the button and spoken.
  expect(screen.getByRole('button', { name: 'Filters, 3 on' })).toBeTruthy();
});

it('closing the sheet discards the draft', async () => {
  await render(<ResultsScreen {...props()} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Filters' }));
  const sheet = within(screen.getByTestId('filters-sheet'));
  await fireEvent.press(sheet.getByRole('checkbox', { name: 'Has a generator' }));
  await fireEvent.press(sheet.getByRole('button', { name: 'Close' }));
  expect(lastFilters()).toEqual({ sort: 'newest' });
  await fireEvent.press(screen.getByRole('button', { name: 'Filters' }));
  expect(
    within(screen.getByTestId('filters-sheet')).getByRole('checkbox', { name: 'Has a generator' }),
  ).not.toBeChecked();
});

it('a minimum above the maximum is a field error, not applied', async () => {
  await render(<ResultsScreen {...props()} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Filters' }));
  const sheet = within(screen.getByTestId('filters-sheet'));
  await fireEvent.changeText(sheet.getByLabelText('Minimum (₦)'), '50000');
  await fireEvent.changeText(sheet.getByLabelText('Maximum (₦)'), '20000');
  await fireEvent.press(sheet.getByRole('button', { name: 'Show results' }));
  expect(sheet.getByText('The maximum must be at least the minimum.')).toBeTruthy();
  expect(lastFilters()).toEqual({ sort: 'newest' });
});

it('hotel filters never offer bed size, floor or dates; events get dates', async () => {
  const view = await render(<ResultsScreen {...props()} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Filters' }));
  const hotelSheet = within(screen.getByTestId('filters-sheet'));
  for (const word of [/bed/i, /floor/i, /date/i, /check-?in/i, /today/i, /weekend/i])
    expect(hotelSheet.queryByText(word)).toBeNull();
  expect(hotelSheet.getByText('Guest rating')).toBeTruthy();

  current = listings([EVENT]);
  await view.rerender(<ResultsScreen {...props({ category: 'events' })} />);
  const eventSheet = within(screen.getByTestId('filters-sheet'));
  // Sort lives in its own pill on Results, not in the sheet.
  expect(eventSheet.queryByRole('radio', { name: 'Soonest' })).toBeNull();
  await fireEvent.press(eventSheet.getByRole('radio', { name: 'Pick a date' }));
  await fireEvent.press(eventSheet.getByRole('radio', { name: 'Tue 20 Oct' }));
  await fireEvent.press(eventSheet.getByRole('button', { name: 'Show results' }));
  expect(lastFilters()).toEqual({ sort: 'newest', eventDate: '2026-10-20' });
});

it('filters that rule everything out: each one can be removed in a tap', async () => {
  await render(<ResultsScreen {...props()} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Filters' }));
  await fireEvent.press(
    within(screen.getByTestId('filters-sheet')).getByRole('checkbox', {
      name: 'Breakfast included',
    }),
  );
  current = listings([]);
  await fireEvent.press(
    within(screen.getByTestId('filters-sheet')).getByRole('button', { name: 'Show results' }),
  );
  const near = within(screen.getByTestId('near-matches'));
  // Nothing close turned up (the rails are empty here), so the note promises nothing more.
  expect(near.getByText('Nothing in Lagos matches all your filters yet.')).toBeTruthy();
  await fireEvent.press(near.getByRole('button', { name: 'Remove Breakfast included, filter' }));
  expect(lastFilters()).toEqual({ sort: 'newest' });
  expect(screen.getByRole('button', { name: 'Filters' })).toBeTruthy();
});

it('hotel needs: generator, breakfast, certified, guests and amenities, with a live count', async () => {
  await render(<ResultsScreen {...props()} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Filters' }));
  const sheet = within(screen.getByTestId('filters-sheet'));
  // Opened: the count for what is applied ("Show 12 hotels", from the route's total).
  expect(sheet.getByTestId('filters-show')).toHaveTextContent('Show 12 hotels');
  await fireEvent.press(sheet.getByRole('checkbox', { name: 'NIHOTOUR certified' }));
  await fireEvent.press(sheet.getByRole('checkbox', { name: 'Pool' }));
  await fireEvent.press(sheet.getByRole('checkbox', { name: 'Wi-Fi' }));
  await fireEvent(sheet.getByTestId('guests-stepper'), 'accessibilityAction', {
    nativeEvent: { actionName: 'increment' },
  });
  expect(sheet.getByTestId('guests-label')).toHaveTextContent('2 or more');
  // Until the draft holds still, the button doesn't claim a number.
  expect(sheet.getByTestId('filters-show')).toHaveTextContent('Show results');
  await fireEvent.press(sheet.getByRole('radio', { name: '₦50k–₦100k' }));
  await fireEvent.press(sheet.getByTestId('filters-show'));
  expect(lastFilters()).toEqual({
    sort: 'newest',
    certified: true,
    amenities: ['waves', 'wifi'],
    guests: 2,
    priceMin: 50000,
    priceMax: 100000,
  });
  expect(screen.getByRole('button', { name: 'Filters, 5 on' })).toBeTruthy();
});

it('sort applies from its own sheet', async () => {
  await render(<ResultsScreen {...props()} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Sort: Newest' }));
  await fireEvent.press(
    within(screen.getByTestId('sort-sheet')).getByRole('radio', { name: 'Top rated' }),
  );
  expect(lastFilters()).toEqual({ sort: 'top_rated' });
  expect(screen.getByRole('button', { name: 'Filters' })).toBeTruthy();
});

// Web PR 263: most reviewed first (events: the server falls back to soonest).
it('sort offers Popular', async () => {
  await render(<ResultsScreen {...props()} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Sort: Newest' }));
  await fireEvent.press(
    within(screen.getByTestId('sort-sheet')).getByRole('radio', { name: 'Popular' }),
  );
  expect(lastFilters()).toEqual({ sort: 'popular' });
});

// Coordinator ruling 2026-12-21: for events Popular is Soonest's order, so it isn't offered there.
it('events never offer Popular (it would repeat Soonest)', async () => {
  current = listings([EVENT]);
  await render(<ResultsScreen {...props({ category: 'events' })} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Sort: Newest' }));
  const sheet = within(screen.getByTestId('sort-sheet'));
  expect(sheet.getByRole('radio', { name: 'Soonest' })).toBeTruthy();
  expect(sheet.queryByRole('radio', { name: 'Popular' })).toBeNull();
});

// UX and code review 2026-11-17: never promise what didn't come back, never hide a failure.
it('nothing close either: no promise, and Change search as the way out', async () => {
  current = listings([]);
  const p = props();
  await render(<ResultsScreen {...p} />);
  const near = within(screen.getByTestId('near-matches'));
  expect(near.getByText('No hotels in Lagos yet.')).toBeTruthy();
  await fireEvent.press(near.getByRole('button', { name: 'Change search' }));
  expect(p.onChangeSearch).toHaveBeenCalled();
});

it('suggestions that failed to load say so with Try again, never "nothing close"', async () => {
  current = listings([]);
  const refetch = jest.fn();
  mockRail.mockImplementation(() => ({
    items: [],
    totalCount: null,
    loading: false,
    failed: true,
    error: { kind: 'network' as const },
    retryAfterSec: null,
    refetch,
  }));
  await render(<ResultsScreen {...props()} />);
  const near = within(screen.getByTestId('near-matches'));
  expect(near.queryByRole('button', { name: 'Change search' })).toBeNull();
  await fireEvent.press(near.getByRole('button', { name: 'Try again' }));
  expect(refetch).toHaveBeenCalled();
});

it('a sort alone is never offered as a filter to remove', async () => {
  current = listings([]);
  await render(<ResultsScreen {...props()} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Sort: Newest' }));
  await fireEvent.press(
    within(screen.getByTestId('sort-sheet')).getByRole('radio', { name: 'Highest price' }),
  );
  expect(screen.getByTestId('near-matches')).toBeTruthy();
  expect(screen.queryByRole('button', { name: /, filter$/ })).toBeNull();
});

it('one or two exact matches: the closest follow under them, never repeating one', async () => {
  current = listings([hotel('h1', 'Lagoon-view room')]);
  railReturns([hotel('h1', 'Lagoon-view room'), hotel('h2', 'Island Suites')], 2, 'hotels');
  await render(<ResultsScreen {...props()} />);
  expect(screen.getByRole('header', { name: 'Close to what you asked' })).toBeTruthy();
  expect(screen.getAllByText('Lagoon-view room')).toHaveLength(1);
  expect(screen.getAllByText('Island Suites').length).toBeGreaterThan(0);
});

it('pages that held nothing yet say so above Load more', async () => {
  current = listings([], { hasMore: true });
  await render(<ResultsScreen {...props({ category: 'events' })} />);
  expect(screen.queryByTestId('results-empty')).toBeNull();
  const footer = within(screen.getByTestId('load-more'));
  expect(footer.getByText('Nothing here yet — load more to keep looking.')).toBeTruthy();
  await fireEvent.press(footer.getByRole('button', { name: 'Load more' }));
  expect(current.loadMore).toHaveBeenCalledTimes(1);
});
