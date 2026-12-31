import type { Activity, Balance, CanWithdraw } from '@/features/customer/schemas/balance';

import {
  actionsFor,
  latestFor,
  primaryAction,
  unreachable,
  walletState,
  type About,
} from '../walletState';

const NOW = Date.parse('2026-12-26T13:20:00Z'); // 2:20 pm in Lagos
const ago = (minutes: number) => new Date(NOW - minutes * 60_000).toISOString();
const entry = (over: Partial<Activity> = {}): Activity => ({
  id: 'e1',
  kind: 'refund',
  title: 'The Lagoon House Ikoyi',
  detail: 'Refund',
  photo_url: null,
  poster: false,
  amount: 52500,
  status: 'done',
  created_at: ago(5),
  reference: 'BH-7F3A-29CD',
  ...over,
});
const withdrawal = (over: Partial<Activity> = {}) =>
  entry({
    kind: 'withdrawal',
    title: 'GTBank ••••4821',
    detail: 'Withdrawal',
    amount: -52500,
    status: 'on_its_way',
    ...over,
  });
const OPEN: CanWithdraw = {
  enabled: true,
  amount: 52500,
  to_bank: 52500,
  to_source: [],
  owed: 0,
  min: 1000,
  left_today: 3,
  identity_verified: true,
  bank_usable_from: null,
};
const HAS: Balance = {
  balance: 52500,
  locked: false,
  known: { spendable: 52500, on_hold: 0, owed: 0 },
  vendor: false,
};
const known = (over: Partial<NonNullable<Balance['known']>>): Balance => ({
  ...HAS,
  known: { spendable: 52500, on_hold: 0, owed: 0, ...over },
  vendor: false,
});
const EMPTY: Balance = {
  balance: 0,
  locked: false,
  known: { spendable: 0, on_hold: 0, owed: 0 },
  vendor: false,
};
const state = (over: Partial<About> = {}) =>
  walletState({
    name: 'Ada',
    wallet: HAS,
    canAdd: { enabled: true },
    canWithdraw: OPEN,
    latest: null,
    now: NOW,
    ...over,
  });
const all = (s: ReturnType<typeof state>) => JSON.stringify(s);

describe('walletState', () => {
  it('says a refund just arrived, for a day', () => {
    expect(state({ latest: entry() })).toMatchObject({
      heading: 'Your refund is here, Ada',
      line: 'From The Lagoon House Ikoyi',
    });
    expect(state({ latest: entry({ created_at: ago(25 * 60) }) })).toBeNull();
    expect(state({ latest: entry({ title: 'Refund', detail: null }) })?.line).toBe(
      '₦52,500 is in your wallet.',
    );
  });

  it('says withdrawals are not open only when that is known and there is money', () => {
    const off = { ...OPEN, enabled: false };
    expect(state({ canWithdraw: off, latest: entry() })).toMatchObject({
      heading: 'Withdrawals aren’t open yet',
      line: expect.stringContaining('₦52,500 is safe here, Ada') as string,
    });
    expect(state({ canWithdraw: off, wallet: EMPTY })?.heading).toBe('Your wallet is ready, Ada');
    expect(state({ canWithdraw: undefined })).toBeNull();
  });

  it('says what is on hold, owed or locked, before any news', () => {
    const held = state({ wallet: known({ on_hold: 20000, spendable: 32500 }), latest: entry() });
    expect(held?.heading).toBe('₦20,000 is on hold');
    expect(held?.contact).toBe(true);
    const owes = state({
      wallet: known({ owed: 20000 }),
      latest: withdrawal({ status: 'checking' }),
    });
    expect(owes?.heading).toBe('Your wallet owes ₦20,000');
    expect(owes?.line).toMatch(/by bank transfer/);
    expect(state({ wallet: known({ owed: 20000 }), canAdd: { enabled: false } })?.line).not.toMatch(
      /adding money/,
    );
    expect(state({ wallet: { ...HAS, locked: true }, latest: entry() })).toMatchObject({
      heading: 'Your wallet is locked',
      contact: true,
    });
  });

  it('says where a withdrawal is', () => {
    const checking = state({ latest: withdrawal({ status: 'checking' }) });
    expect(checking?.heading).toBe('We’re checking with GTBank, Ada');
    expect(checking?.steps.map((s) => s.state)).toEqual(['done', 'done', 'wait']);
    const sent = state({ latest: withdrawal() });
    expect(sent?.heading).toBe('₦52,500 is on its way, Ada');
    expect(sent?.reference).toBe('BH-7F3A-29CD');
    expect(state({ latest: withdrawal({ title: 'Your card ••••4081' }) })?.line).toMatch(
      /few days/,
    );
    expect(state({ latest: withdrawal({ status: 'done' }) })?.heading).toBe(
      '₦52,500 was sent to GTBank, Ada',
    );
  });

  it('never calls money that came back a failure', () => {
    const back = state({ latest: withdrawal({ status: 'sent_back' }) });
    expect(back?.heading).toBe('Your money came back, Ada');
    expect(all(back)).not.toMatch(/fail|didn’t accept/i);
    expect(back?.action?.to).toBe('bank');
    expect(
      state({ latest: withdrawal({ status: 'sent_back', title: 'Your card ••••4081' }) })?.action,
    ).toBeNull();
    expect(state({ latest: withdrawal({ status: 'partly_sent' }) })?.heading).toMatch(/^Part of/);
    expect(
      state({ latest: withdrawal({ status: 'sent_back', created_at: ago(8 * 24 * 60) }) }),
    ).toBeNull();
  });

  it('says a payment in is being confirmed, or looked into', () => {
    const added = (status: string) =>
      entry({ kind: 'added', title: 'Money added', detail: 'By card', amount: 20000, status });
    expect(state({ latest: added('on_its_way') })).toMatchObject({
      heading: 'We’re confirming your ₦20,000, Ada',
      line: expect.stringMatching(/nothing was taken/) as string,
    });
    expect(state({ latest: added('problem') })?.contact).toBe(true);
    expect(state({ latest: added('done') })?.heading).toBe('₦20,000 is in your wallet, Ada');
  });

  it('welcomes a new wallet, and offers adding only where it is open', () => {
    expect(state({ wallet: EMPTY })?.line).toMatch(/Add money/);
    expect(state({ wallet: EMPTY, canAdd: { enabled: false } })?.line).not.toMatch(/add/i);
    expect(state({ wallet: EMPTY, latest: undefined })).toBeNull(); // the list isn't read yet
  });

  it('shows a balance without a hold line when the rest could not be read', () => {
    expect(state({ wallet: { ...HAS, known: null }, canWithdraw: undefined })).toBeNull();
  });

  it('says money that can be spent but not sent out', () => {
    expect(state({ canWithdraw: { ...OPEN, amount: 0 }, latest: entry() })?.heading).toBe(
      'Your ₦52,500 can’t be sent to a bank',
    );
  });

  it('leaves out what a newer server says and we don’t know', () => {
    expect(state({ latest: entry({ kind: 'gift', status: 'sparkling' }) })).toBeNull();
    expect(state({ latest: withdrawal({ status: 'sparkling' }) })).toBeNull();
    expect(state({ name: null, latest: entry() })?.heading).toBe('Your refund is here');
  });
});

describe('latestFor', () => {
  it('puts one still moving before a newer finished one', () => {
    const moving = withdrawal({ id: 'w' });
    expect(latestFor([entry(), moving])).toBe(moving);
    expect(latestFor([entry({ id: 'a' }), entry({ id: 'b' })])?.id).toBe('a');
    expect(latestFor([])).toBeNull();
  });
});

describe('actions', () => {
  const withdraw = (canWithdraw: CanWithdraw | undefined, wallet?: Balance) =>
    actionsFor({ canAdd: undefined, canWithdraw, wallet }).find((a) => a.key === 'withdraw');

  it('has no Add money button while adding is off or unknown', () => {
    const keys = (canAdd: { enabled: boolean } | undefined) =>
      actionsFor({ canAdd, canWithdraw: OPEN, wallet: HAS }).map((a) => a.key);
    expect(keys({ enabled: true })).toEqual(['add', 'withdraw', 'bank', 'help']);
    expect(keys({ enabled: false })).toEqual(['withdraw', 'bank', 'help']);
    expect(keys(undefined)).toEqual(['withdraw', 'bank', 'help']);
  });

  it('says why Withdraw is off', () => {
    expect(withdraw(OPEN)).toEqual({ key: 'withdraw', enabled: true, why: null });
    expect(withdraw({ ...OPEN, enabled: false })?.why).toBe('Withdrawals aren’t open yet');
    expect(withdraw({ ...OPEN, owed: 20000 })?.why).toBe('Your wallet owes ₦20,000');
    expect(withdraw(undefined)).toEqual({ key: 'withdraw', enabled: false, why: null });
    const none = { ...OPEN, amount: 0 };
    expect(withdraw(none, EMPTY)?.why).toBe('There’s nothing to withdraw');
    expect(withdraw(none, { ...HAS, locked: true })?.why).toBe('Your wallet is locked');
    expect(withdraw(none, known({ spendable: 0, on_hold: 52500 }))?.why).toBe(
      'Your money is on hold',
    );
    expect(withdraw(none, HAS)?.why).toBe('It can’t be sent to a bank');
    expect(withdraw(none)?.why).toBe('You can’t withdraw right now');
    expect(withdraw(none, { ...HAS, known: null })?.why).toBe('You can’t withdraw right now');
  });

  it('makes one button the main one', () => {
    const main = (canWithdraw: CanWithdraw, enabled = true) =>
      primaryAction(actionsFor({ canAdd: { enabled }, canWithdraw, wallet: HAS }));
    expect(main(OPEN)).toBe('withdraw');
    expect(main({ ...OPEN, amount: 0 })).toBe('add');
    expect(main({ ...OPEN, amount: 0 }, false)).toBe('withdraw');
  });
});

it('without a connection, keeps the last balance, and never says ₦0 the first time', () => {
  expect(unreachable({ name: 'Ada', seen: true }).heading).toBe('We can’t reach your wallet, Ada');
  expect(unreachable({ name: 'Ada', seen: true }).line).toMatch(/last balance/);
  expect(unreachable({ name: null, seen: false }).line).toMatch(/safe/);
  expect(JSON.stringify(unreachable({ name: null, seen: false }))).not.toMatch(/₦/);
});
