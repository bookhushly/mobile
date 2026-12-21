import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';

import { fetchListings } from '@/features/customer/api/listingsApi';
import { makeQueryClient, wrapper } from '@/features/customer/hooks/__tests__/customerTestUtils';
import { useSaved, type Saved } from '@/features/customer/hooks/useSaved';
import type { HotelItem } from '@/features/customer/schemas/listings';
import { ResultsScreen } from '@/features/customer/screens/ResultsScreen';
import { err, ok } from '@/shared/lib/result';

// Review round 1: the closest-elsewhere step on the real hooks (useListings, useListingsRail,
// useClosestMatches); only the HTTP call is faked at the API module.
jest.mock('@/shared/api/instance', () => ({
  api: {},
  clock: { serverNow: () => Date.parse('2026-10-13T11:00:00Z') },
}));
jest.mock('@/features/customer/api/listingsApi', () => ({ fetchListings: jest.fn() }));
jest.mock('@/features/customer/hooks/useSaved', () => ({ useSaved: jest.fn() }));
jest.mock('expo-router', () => ({ useIsFocused: () => true }));
const mockFetch = jest.mocked(fetchListings);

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

const GARKI: HotelItem = {
  id: 'h5',
  title: 'Garki Suites',
  location: null,
  price: 45000,
  media_urls: null,
  city: 'Garki',
  state: 'FCT',
  avg_rating: null,
  review_count: 0,
  breakfast_offered: null,
  generator_available: null,
  match_score: 0,
  unmet: [],
};
const none = () => Promise.resolve(ok({ items: [], totalCount: 0 }));

let wider: () => ReturnType<typeof fetchListings>;
beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(useSaved).mockReturnValue(SAVED);
  // Nothing in Lagos, exact or closest; the closest search without the place answers `wider`.
  mockFetch.mockImplementation((_c, _cat, p) =>
    p.match === 'closest' && p.state === undefined ? wider() : none(),
  );
});

const props = () => ({
  userId: 'u1',
  query: { category: 'hotels' as const, q: '', state: 'Lagos' },
  onBack: jest.fn(),
  onOpenListing: jest.fn(),
  onChangeSearch: jest.fn(),
  onSignInAgain: jest.fn(),
});

it('nothing in Lagos: a skeleton while the wider search loads, then the closest elsewhere', async () => {
  let answer: (v: Awaited<ReturnType<typeof fetchListings>>) => void = () => undefined;
  wider = () =>
    new Promise((r) => {
      answer = r;
    });
  await render(<ResultsScreen {...props()} />, { wrapper: wrapper(makeQueryClient()) });
  await waitFor(() => {
    expect(mockFetch.mock.calls.some(([, , p]) => p.match === 'closest' && !p.state)).toBe(true);
  });
  const near = within(screen.getByTestId('near-matches'));
  // Never a flash of "Change search" before the wider answer.
  expect(near.queryByRole('button', { name: 'Change search' })).toBeNull();
  expect(near.getByLabelText('Loading')).toBeTruthy();
  await act(async () => {
    answer(ok({ items: [GARKI], totalCount: 1 }));
    await Promise.resolve();
  });
  expect(await screen.findByText('Garki Suites')).toBeTruthy();
  expect(screen.getByRole('header', { name: 'Closest elsewhere' })).toBeTruthy();
  expect(screen.getByText('No hotels in Lagos yet. Here’s what’s closest elsewhere.')).toBeTruthy();
  expect(screen.getByText('Garki, FCT')).toBeTruthy();
});

it('nothing elsewhere either: Change search', async () => {
  wider = none;
  const p = props();
  await render(<ResultsScreen {...p} />, { wrapper: wrapper(makeQueryClient()) });
  const change = await screen.findByRole('button', { name: 'Change search' });
  await fireEvent.press(change);
  expect(p.onChangeSearch).toHaveBeenCalled();
});

it('the wider search failed: Try again, never "nothing"', async () => {
  wider = () => Promise.resolve(err({ kind: 'network' }));
  await render(<ResultsScreen {...props()} />, { wrapper: wrapper(makeQueryClient()) });
  expect(await screen.findByTestId('near-failed', {}, { timeout: 10_000 })).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Change search' })).toBeNull();
}, 15_000);
