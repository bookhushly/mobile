import { act, renderHook, waitFor } from '@testing-library/react-native';

import { fetchListings } from '@/features/customer/api/listingsApi';
import type { Category } from '@/features/customer/domain/discover';
import { forgetFeaturedShown, useFeaturedRail } from '@/features/customer/hooks/useFeaturedRail';
import type { ListingsWhere } from '@/features/customer/hooks/customerKeys';
import type { EventItem, HotelItem, ListingsPage } from '@/features/customer/schemas/listings';
import type { ApiError } from '@/shared/lib/errors';
import { ok, type Result } from '@/shared/lib/result';

import { makeQueryClient, wrapper } from './customerTestUtils';

// The real hook and the real useListingsRail; only the HTTP call is faked (review round 1).
jest.mock('@/shared/api/instance', () => ({ api: {}, clock: { serverNow: () => 0 } }));
jest.mock('@/features/customer/api/listingsApi', () => ({ fetchListings: jest.fn() }));
const mockFetch = jest.mocked(fetchListings);

const NOW = Date.UTC(2026, 9, 13, 11);
const LAGOS: ListingsWhere = { q: '', state: 'Lagos' };
const ABUJA: ListingsWhere = { q: '', state: 'FCT' };

const hotel = (id: string, rank: number): HotelItem => ({
  id,
  title: `Hotel ${id}`,
  location: null,
  price: 45000,
  media_urls: null,
  city: null,
  state: null,
  avg_rating: null,
  review_count: null,
  breakfast_offered: null,
  generator_available: null,
  featured: true,
  featured_rank: rank,
});
const event = (id: string, rank: number): EventItem => ({
  id,
  title: `Event ${id}`,
  location: null,
  price: 5000,
  media_urls: null,
  vendor_name: null,
  event_date: '2026-10-20T00:00:00',
  event_time: null,
  low_stock_threshold: null,
  featured: true,
  featured_rank: rank,
});
type Page = ListingsPage<HotelItem | EventItem>;
type Answer = Promise<Result<Page, ApiError>>;
const page = (items: (HotelItem | EventItem)[]): Answer =>
  Promise.resolve(ok({ items, totalCount: items.length }));

// Answers per category and state; anything not set never answers (still loading).
let answers: Record<string, () => Answer>;
const keyOf = (cat: Category, params: Readonly<Record<string, string>>) =>
  `${cat}:${params.state ?? '*'}`;

beforeEach(() => {
  jest.clearAllMocks();
  forgetFeaturedShown();
  answers = {};
  mockFetch.mockImplementation((_c, cat, params) => {
    const a = answers[keyOf(cat, params)];
    return a === undefined ? new Promise(() => undefined) : a();
  });
});

function mount(where: ListingsWhere, qc = makeQueryClient()) {
  return renderHook(({ w }: { w: ListingsWhere }) => useFeaturedRail(w, true, NOW, 10), {
    initialProps: { w: where },
    wrapper: wrapper(qc),
  });
}

it('asks with featured=true, events anywhere and stays in the place', async () => {
  await mount(LAGOS);
  const asked = mockFetch.mock.calls.map(
    ([, cat, p]) => `${cat}:${p.state ?? '*'}:${p.featured ?? '-'}`,
  );
  expect(asked.sort()).toEqual([
    'events:*:true',
    'hotels:Lagos:true',
    'serviced_apartments:Lagos:true',
  ]);
});

it('shows what has arrived, in rank order, without waiting for all three', async () => {
  answers['events:*'] = () => page([event('e1', 2)]);
  let resolveHotels: (v: Result<Page, ApiError>) => void = () => undefined;
  answers['hotels:Lagos'] = () =>
    new Promise((r) => {
      resolveHotels = r;
    });
  const { result } = await mount(LAGOS);
  await waitFor(() => {
    expect(result.current.cards.map((c) => c.id)).toEqual(['e1']);
  });
  await act(async () => {
    resolveHotels(ok({ items: [hotel('h1', 1)], totalCount: 1 }));
    await Promise.resolve();
  });
  await waitFor(() => {
    expect(result.current.cards.map((c) => c.id)).toEqual(['h1', 'e1']);
  });
});

it('a changed place keeps the last answer until the new one is in', async () => {
  answers['events:*'] = () => page([]);
  answers['serviced_apartments:Lagos'] = () => page([]);
  answers['hotels:Lagos'] = () => page([hotel('h1', 1)]);
  const { result, rerender } = await mount(LAGOS);
  await waitFor(() => {
    expect(result.current.cards.map((c) => c.id)).toEqual(['h1']);
  });
  answers['serviced_apartments:FCT'] = () => page([]);
  // hotels:FCT never answers.
  await rerender({ w: ABUJA });
  expect(result.current.cards.map((c) => c.id)).toEqual(['h1']);
});

it('nothing featured anywhere: no cards and no skeleton', async () => {
  answers['events:*'] = () => page([]);
  answers['hotels:Lagos'] = () => page([]);
  answers['serviced_apartments:Lagos'] = () => page([]);
  const { result } = await mount(LAGOS);
  await waitFor(() => {
    expect(mockFetch).toHaveBeenCalledTimes(3);
  });
  await act(() => Promise.resolve());
  expect(result.current.cards).toEqual([]);
  expect(result.current.loading).toBe(false);
});

it('nothing in yet and never shown before: no skeleton', async () => {
  const { result } = await mount(LAGOS);
  expect(result.current.cards).toEqual([]);
  expect(result.current.loading).toBe(false);
});

it('nothing in yet, but the rail had cards last time: the skeleton holds its place', async () => {
  answers['events:*'] = () => page([event('e1', 1)]);
  const shown = await mount(LAGOS);
  await waitFor(() => {
    expect(shown.result.current.cards).toHaveLength(1);
  });
  // A fresh cache (nothing in yet) and a new place: the rail had cards last time.
  delete answers['events:*'];
  await shown.rerender({ w: ABUJA });
  const fresh = await mount(ABUJA, makeQueryClient());
  await waitFor(() => {
    expect(fresh.result.current.loading).toBe(true);
  });
  expect(fresh.result.current.cards).toEqual([]);
});
