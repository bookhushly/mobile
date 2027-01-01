import {
  addHint,
  addProblem,
  addStep,
  quickAmounts,
  topupAnswer,
  topupName,
  topupView,
  usualAmount,
  waysToAdd,
  withinReach,
} from '@/features/customer/domain/balance/addMoney';
import type { CanAdd } from '@/features/customer/schemas/balance';
import type { SavedItem } from '@/features/customer/api/savedDb';
import { errorFromResponse } from '@/shared/lib/errors';
import { err, ok } from '@/shared/lib/result';

const CAN: CanAdd = {
  enabled: true,
  min: 1000,
  max: 200000,
  left_today: 5,
  room: 500000,
  methods: ['card', 'bank_transfer'],
  identity_verified: true,
  vendor: false,
  card_blocked: false,
};
const PAGE = 'https://checkout.paystack.com/abc';
const said = (status: number, code: string) =>
  err(errorFromResponse(status, { code, error: 'Said.' }, { get: () => null }));
const topup = (over: object = {}) =>
  ok({
    id: 't1',
    amount: 20000,
    method: 'card',
    status: 'pending',
    checkout_url: PAGE,
    ...over,
  });

describe('what can be added', () => {
  it('offers the ways the server lists, leaving out one this app can’t word', () => {
    expect(
      waysToAdd({ ...CAN, methods: ['card', 'bank_transfer', 'ussd'] }).map((w) => w.key),
    ).toEqual(['card', 'bank_transfer']);
    expect(waysToAdd({ ...CAN, card_blocked: true }).map((w) => w.key)).toEqual(['bank_transfer']);
  });

  it('says what is wrong with an amount', () => {
    const wrong = (amount: number | null, can: Partial<CanAdd> = {}) =>
      addProblem({ ...CAN, ...can }, amount, 'card');
    expect(wrong(20000)).toBeNull();
    expect(wrong(null)?.code).toBe('no_amount');
    expect(wrong(999.99)?.words).toBe('The least you can add is ₦1,000');
    expect(wrong(200000.01)?.words).toBe('The most you can add at once is ₦200,000');
    expect(wrong(20000, { room: 15000 })?.words).toBe('Your wallet has room for ₦15,000 more');
    expect(addProblem({ ...CAN, card_blocked: true }, 20000, 'card')?.code).toBe('card_blocked');
  });

  it('shows the balance under the amount until something is wrong', () => {
    expect(addHint(null, 52500)).toEqual({ words: 'You have ₦52,500 now', wrong: false });
    expect(addHint(null, undefined).words).toBe('This goes into your wallet');
    expect(addHint(addProblem(CAN, null, 'card'), undefined).words).toBe('Enter an amount');
    expect(addHint(addProblem(CAN, 500, 'card'), 52500).wrong).toBe(true);
    expect(addHint(addProblem(CAN, null, 'card'), 52500).wrong).toBe(false);
  });

  it('starts at ₦20,000, or at what there is room for', () => {
    expect(usualAmount(CAN)).toBe(20000);
    expect(usualAmount({ ...CAN, room: 7000 })).toBe(7000);
    expect(quickAmounts(CAN)).toEqual([5000, 10000, 20000, 50000]);
    expect(quickAmounts({ ...CAN, room: 12000 })).toEqual([5000, 10000]);
  });
});

describe('what the page asks for', () => {
  const heading = (can: Partial<CanAdd>) => {
    const s = addStep({ ...CAN, ...can });
    return s.show === 'stopped' ? s.state.heading : s.show;
  };
  it('never asks for a NIN from someone who couldn’t add', () => {
    const no = { identity_verified: false };
    expect(heading(no)).toBe('identity');
    expect(heading({ ...no, enabled: false })).toBe('Adding money isn’t open yet');
    expect(heading({ ...no, left_today: 0 })).toBe('That’s all for today');
    expect(heading({ ...no, room: 500 })).toBe('Your wallet is full');
    expect(heading({ ...no, card_blocked: true, methods: ['card'] })).toBe(
      'You can’t add by card right now',
    );
    expect(heading({ methods: [] })).toBe('You can’t add money right now');
    expect(heading({})).toBe('amount');
  });
});

describe('what an answer to starting one means', () => {
  it('opens only Paystack’s own page', () => {
    expect(topupAnswer(topup())).toBe('open');
    expect(topupAnswer(topup({ checkout_url: 'https://paystack.com.evil.example/x' }))).toBe(
      'ask_again',
    );
    expect(topupAnswer(topup({ checkout_url: null }))).toBe('ask_again');
  });
  it('replaces a key that is finished', () => {
    expect(topupAnswer(topup({ status: 'credited' }))).toBe('new_key');
    expect(topupAnswer(said(409, 'start_again'))).toBe('new_key');
    expect(topupAnswer(said(409, 'idempotency_key_reused'))).toBe('new_key');
  });
  it('tells a refusal from not knowing', () => {
    expect(topupAnswer(said(409, 'daily_limit'))).toBe('refused');
    expect(topupAnswer(said(503, 'adding_off'))).toBe('refused');
    expect(topupAnswer(said(503, 'try_later'))).toBe('ask_again');
    expect(topupAnswer(said(429, 'rate_limited'))).toBe('ask_again');
    expect(topupAnswer(err({ kind: 'timeout' }))).toBe('ask_again');
  });
  it('keeps one key for each amount and way', () => {
    expect(topupName(20000.5, 'card')).toBe('add:2000050:card');
  });
});

describe('back from Paystack', () => {
  const about = { amount: 20000, method: 'card', name: 'Ada', since: 0, now: 0 };
  it('is never called paid before the server says so, and nor is it an error', () => {
    const v = topupView({ ...about, status: 'pending' });
    expect(v).toMatchObject({ show: 'confirming', poll: 10_000 });
    expect(v.card.heading).toBe('We’re confirming your ₦20,000, Ada');
    expect(v.card.line).toBe(
      'This is usually quick. You can leave this page, and we’ll tell you when it’s in. If you didn’t finish paying, nothing was taken.',
    );
    expect(v.card.steps.map((s) => s.state)).toEqual(['done', 'now', 'next']);
    expect(topupView({ ...about, status: 'new_word' }).show).toBe('confirming');
  });
  it('stops asking after three minutes', () => {
    const v = topupView({ ...about, method: 'bank_transfer', status: 'pending', now: 180_000 });
    expect(v.poll).toBeNull();
    expect(v.card.line).toMatch(/^It’s taking longer than usual/);
  });
  it('has an ending for each status', () => {
    expect(topupView({ ...about, status: 'credited' })).toMatchObject({
      show: 'added',
      poll: null,
    });
    expect(topupView({ ...about, status: 'expired' }).show).toBe('again');
    const problem = topupView({ ...about, status: 'problem' });
    expect(problem.show).toBe('stopped');
    expect(problem.card.contact).toBe(true);
    expect(topupView({ ...about, status: 'not_found' }).card.heading).toBe(
      'We couldn’t find this payment',
    );
  });
});

describe('saved places within reach', () => {
  const item = (kind: SavedItem['kind'], listingId: string): SavedItem => ({
    id: `s-${listingId}`,
    kind,
    listingId,
    title: listingId,
    image: null,
    location: null,
    createdAt: '2026-12-01T00:00:00Z',
  });
  const read = <T>(rows: Record<string, T>) => ({
    asked: new Set(Object.keys(rows)),
    rows: new Map(Object.entries(rows)),
  });
  const hotel = (id: string, price: number | null) => ({
    id,
    name: `Hotel ${id}`,
    city: 'Lagos',
    image_urls: [`https://img.example.com/${id}.jpg`],
    min_room_price: price,
  });
  const flat = (id: string, price: number) => ({
    id,
    name: `Flat ${id}`,
    area: null,
    city: 'Lagos',
    image_urls: [],
    price_per_night: price,
    price_per_week: null,
    price_per_month: null,
  });
  it('gives the two saved last that this much pays for', () => {
    const items = [
      item('hotel', 'a'),
      item('hotel', 'b'),
      item('apartment', 'c'),
      item('hotel', 'd'),
    ];
    const facts = {
      event: undefined,
      hotel: read({ a: hotel('a', 90000), b: hotel('b', 62000), d: hotel('d', 100) }),
      apartment: read({ c: flat('c', 38000) }),
    };
    expect(withinReach(items, facts, 72500, 0)).toEqual([
      {
        kind: 'hotel',
        id: 'b',
        title: 'Hotel b',
        image: 'https://img.example.com/b.jpg',
        price: { amount: 62000, unit: 'night', prefix: 'From' },
      },
      {
        kind: 'apartment',
        id: 'c',
        title: 'Flat c',
        image: null,
        price: { amount: 38000, unit: 'night', varies: false },
      },
    ]);
  });
  it('shows none without a price or a read', () => {
    const facts = { event: undefined, hotel: read({ a: hotel('a', null) }), apartment: undefined };
    expect(withinReach([item('hotel', 'a'), item('apartment', 'c')], facts, 72500, 0)).toEqual([]);
  });
});
