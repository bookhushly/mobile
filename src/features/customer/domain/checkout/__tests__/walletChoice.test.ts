import type { Balance, CanAdd } from '@/features/customer/schemas/balance';
import { readFor, walletChoice, walletStep, type WalletChoice } from '../walletChoice';

const ADD: CanAdd = {
  enabled: true,
  min: 1000,
  max: 500000,
  left_today: 5,
  room: 900000,
  methods: ['card'],
  identity_verified: true,
  vendor: false,
  card_blocked: false,
};
const has = (spendable: number, over: Partial<Balance> = {}): Balance => ({
  balance: spendable,
  locked: false,
  known: { spendable, on_hold: 0, owed: 0 },
  vendor: false,
  ...over,
});
type About = Parameters<typeof walletChoice>[0];
const choice = (spendable: number, over: Partial<About> = {}) =>
  walletChoice({ wallet: has(spendable), canAdd: ADD, total: 44500, what: 'stay', ...over });

describe('walletChoice', () => {
  it('is not there for a vendor, a locked wallet, or a balance or price we don’t know', () => {
    expect(choice(0, { wallet: null })).toBeNull();
    expect(choice(0, { wallet: has(9e6, { known: null }) })).toBeNull();
    expect(choice(0, { wallet: has(9e6, { vendor: true, known: null }) })).toBeNull();
    expect(choice(90000, { canAdd: { ...ADD, vendor: true } })).toBeNull();
    expect(choice(0, { wallet: has(90000, { locked: true }) })).toBeNull();
    expect(choice(90000, { total: 0 })).toBeNull();
    expect(choice(90000, { total: null })).toBeNull();
  });

  it('enough in the wallet', () => {
    expect(choice(52500)).toEqual({
      state: 'enough',
      label: 'Wallet, ₦52,500',
      line: 'You’ll have ₦8,000 left',
      shortBy: 0,
    });
    expect(choice(44500)?.line).toBe('Exactly enough for this stay');
    expect(choice(44500.1, { total: 44500.1 })?.state).toBe('enough');
  });

  it('short, and money can be added', () => {
    expect(choice(36500)).toEqual({
      state: 'short',
      label: 'Wallet, ₦36,500',
      line: 'You’re ₦8,000 short',
      shortBy: 8000,
    });
    expect(choice(44100)?.shortBy).toBe(400);
    expect(choice(0)?.state).toBe('short');
  });

  it('short, and money can’t be added: shown but not to pick; empty: not shown', () => {
    const off = { ...ADD, enabled: false };
    expect(choice(36500, { canAdd: off })).toMatchObject({
      state: 'off',
      line: 'Not enough for this booking',
    });
    expect(choice(36500, { canAdd: undefined })?.state).toBe('off');
    expect(choice(36500, { canAdd: { ...ADD, room: 100 } })?.state).toBe('off');
    expect(choice(0, { canAdd: off })).toBeNull();
  });

  it('counts only what they can spend', () => {
    const held = has(50000, { known: { spendable: 30000, on_hold: 20000, owed: 0 } });
    expect(choice(0, { wallet: held })?.label).toBe('Wallet, ₦30,000');
  });

  it('stays off, and says why, while a card payment is still going through', () => {
    expect(choice(52500, { clearing: true })).toMatchObject({
      state: 'off',
      line: 'Your earlier payment is still going through',
    });
  });

  it('stays off while our team is checking a payment that was taken', () => {
    expect(choice(52500, { clearing: true, taken: true })).toMatchObject({
      state: 'off',
      line: 'Our team is checking your earlier payment',
    });
  });
});

describe('walletStep', () => {
  const step = (
    c: WalletChoice | null,
    over: Partial<Omit<Parameters<typeof walletStep>[0], 'choice'>> = {},
  ) => {
    if (c === null) throw new Error('no choice');
    return walletStep({
      choice: c,
      canAdd: ADD,
      what: 'stay',
      name: 'Ada',
      credited: null,
      ...over,
    });
  };

  it('enough: pay now', () => {
    expect(step(choice(52500))).toEqual({
      action: 'pay',
      note: 'Paid straight away from your wallet',
      hello: null,
    });
  });

  it('short: add what is missing, then come back', () => {
    expect(step(choice(36500))).toMatchObject({
      action: 'add',
      amount: 8000,
      shortBy: 8000,
      note: 'Add it, then come back here to pay',
    });
    const little = step(choice(44100));
    expect(little).toMatchObject({ amount: 1000, shortBy: 400 });
    expect(little.note).toMatch(/The least you can add is ₦1,000/);
    const parts = step(choice(0, { total: 600000 }));
    expect(parts).toMatchObject({ amount: 500000 });
    expect(parts.note).toMatch(/most you can add at once is ₦500,000/);
  });

  it('back from adding: says so, and that nothing is paid yet', () => {
    expect(step(choice(44500), { credited: 8000 })).toEqual({
      action: 'pay',
      note: 'Nothing is paid until you tap Pay',
      hello: {
        title: 'Your ₦8,000 is in your wallet, Ada',
        line: 'You can pay for your stay now.',
      },
    });
    expect(step(choice(44000), { credited: 8000 }).hello?.line).toBe(
      'You still need ₦500 more for your stay.',
    );
    expect(step(choice(44500), { credited: 8000, name: null }).hello?.title).toBe(
      'Your ₦8,000 is in your wallet',
    );
  });
});

it('readFor takes only one of the six kinds with a real id', () => {
  const id = '0b6f1f4e-2c1a-4f6e-9a39-6f0e7d2b9c11';
  for (const type of ['hotel', 'apartment', 'event', 'car_rental', 'logistics', 'security'])
    expect(readFor(`${type}:${id}`)).toEqual({ type, id });
  for (const bad of [undefined, '', 'hotel', 'hotel:1', `boat:${id}`, `hotel:${id}/x`, ['hotel']])
    expect(readFor(bad)).toBeNull();
});
