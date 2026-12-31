import {
  cantGoBack,
  confirmView,
  doubtWords,
  sentView,
  splitFor,
  withdrawAnswer,
  withdrawStep,
} from '@/features/customer/domain/balance/withdraw';
import type { Balance, CanWithdraw, Withdrawal } from '@/features/customer/schemas/balance';
import { errorFromResponse, type ApiError } from '@/shared/lib/errors';

const NOW = Date.parse('2026-12-31T12:00:00Z');
const at = (hours: number) => new Date(NOW + hours * 3_600_000).toISOString();
const card = (amount: number, last4: string) => ({ amount, source: 'card', last4 });
const can = (over: Partial<CanWithdraw> = {}): CanWithdraw => ({
  enabled: true,
  amount: 50000,
  to_bank: 50000,
  to_source: [],
  owed: 0,
  min: 1000,
  left_today: 3,
  identity_verified: true,
  bank_usable_from: at(-100),
  ...over,
});
const split = (over: Partial<CanWithdraw>, amount: number | null) =>
  splitFor(can(over), amount, NOW);
const answered = (status: number, code?: string): ApiError =>
  errorFromResponse(status, code === undefined ? null : { code }, { get: () => null });

describe('where the money goes', () => {
  it('sends bank money first, then back to the cards in the order listed', () => {
    const one = { amount: 50000, to_bank: 30000, to_source: [card(20000, '4081')] };
    expect(split(one, 40000)).toEqual({
      toBank: 30000,
      toSource: [card(10000, '4081')],
      problem: null,
    });
    expect(split(one, 25000)).toEqual({ toBank: 25000, toSource: [], problem: null });
    const two = {
      amount: 50000,
      to_bank: 30000,
      to_source: [card(12000, '4081'), card(8000, '1234')],
    };
    expect(split(two, 45000).toSource).toEqual([card(12000, '4081'), card(3000, '1234')]);
  });

  it('adds kobo up exactly', () => {
    const s = split({ amount: 0.3, to_bank: 0.1, to_source: [card(0.2, '4081')], min: 0 }, 0.3);
    expect([s.toBank, s.toSource[0]?.amount]).toEqual([0.1, 0.2]);
  });

  it('allows a small amount only to empty the wallet, and never under ₦100', () => {
    expect(split({}, 999).problem).toBe('below_minimum');
    expect(split({ amount: 999, to_bank: 999 }, 999).problem).toBeNull();
    expect(split({ amount: 99, to_bank: 99 }, 99).problem).toBe('below_minimum');
  });

  it.each<[Partial<CanWithdraw>, number | null, string]>([
    [{ enabled: false, identity_verified: false }, 5000, 'withdrawals_off'],
    [{ identity_verified: false }, 5000, 'identity_required'],
    [{ owed: 1 }, 5000, 'wallet_owes'],
    [{ bank_usable_from: null }, 5000, 'no_bank_account'],
    [{ bank_usable_from: at(3) }, 5000, 'bank_account_waiting'],
    [{ left_today: 0 }, 5000, 'daily_limit'],
    [{}, 50001, 'insufficient_balance'],
    [{}, 0, 'no_amount'],
    [{}, null, 'no_amount'],
    [{}, NaN, 'no_amount'],
  ])('%j with %p is stopped by %s', (over, amount, problem) => {
    expect(split(over, amount).problem).toBe(problem);
  });

  it('needs no bank account when it all goes back to a card', () => {
    const only = { to_bank: 0, to_source: [card(50000, '4081')], bank_usable_from: null };
    expect(split(only, 50000).problem).toBeNull();
  });

  it('says how much has nowhere to go back to', () => {
    const known = { spendable: 50000, on_hold: 0, owed: 0 };
    expect(cantGoBack(known, can({ amount: 42000 }))).toBe(
      '₦8,000 can’t be sent back. You can spend it, or contact us.',
    );
    expect(cantGoBack(known, can())).toBeNull();
    expect(cantGoBack(null, can({ amount: 1 }))).toBeNull();
    expect(cantGoBack(known, can({ amount: 0, owed: 1 }))).toBeNull();
  });
});

describe('what an answer means', () => {
  it.each<[ApiError, string]>([
    [answered(409, 'split_changed'), 'show_split'],
    [answered(503, 'withdrawals_off'), 'refused'],
    [answered(503, 'try_later'), 'refused'],
    [answered(409, 'insufficient_balance'), 'refused'],
    [answered(409, 'daily_limit'), 'refused'],
    [answered(409, 'idempotency_key_reused'), 'refused'],
    [answered(403, 'identity_required'), 'refused'],
    [answered(400, 'unresolved_account'), 'refused'],
    [answered(400, 'bad_request'), 'refused'],
    // The money may have been taken: ask again with the same key, and never say it failed.
    [{ kind: 'network' }, 'ask_again'],
    [{ kind: 'timeout' }, 'ask_again'],
    [{ kind: 'validation' }, 'ask_again'],
    [answered(503, 'server_error'), 'ask_again'],
    [answered(503, 'unavailable'), 'ask_again'],
    [answered(502), 'ask_again'],
    [answered(429, 'rate_limited'), 'ask_again'],
    [answered(401, 'unauthorized'), 'ask_again'],
    [answered(400), 'ask_again'],
    [answered(403), 'ask_again'],
    [answered(404), 'ask_again'],
    [answered(409), 'ask_again'],
    [answered(409, 'something_new'), 'ask_again'],
  ])('%j → %s', (e, meaning) => {
    expect(withdrawAnswer(e)).toBe(meaning);
  });

  it('never calls a lost answer a failure', () => {
    for (const e of [answered(500), answered(401), answered(429), { kind: 'timeout' } as const]) {
      const { heading, line } = doubtWords({ error: e });
      expect(`${heading} ${line}`).not.toMatch(/fail|refus|declin/i);
    }
    expect(doubtWords({ refusal: 'You’ve reached today’s limit.' }).line).toContain(
      'The one before it may have gone through',
    );
  });
});

describe('what the page asks for', () => {
  const wallet = (over: Partial<Balance> = {}): Balance => ({
    balance: 50000,
    locked: false,
    known: { spendable: 50000, on_hold: 0, owed: 0 },
    vendor: false,
    ...over,
  });
  const step = (over: Partial<CanWithdraw>, w = wallet()) =>
    withdrawStep(can(over), { now: NOW, wallet: w });
  const heading = (over: Partial<CanWithdraw>, w = wallet()) => {
    const s = step(over, w);
    return s.show === 'stopped' ? s.state.heading : s.show;
  };

  it('goes identity, then bank, then amount', () => {
    expect(step({ identity_verified: false, bank_usable_from: null }).show).toBe('identity');
    expect(step({ bank_usable_from: null }).show).toBe('bank');
    expect(step({}).show).toBe('amount');
    expect(
      step({ to_bank: 0, to_source: [card(50000, '4081')], bank_usable_from: null }).show,
    ).toBe('amount');
  });

  it('asks nobody for their ID or bank when they couldn’t withdraw anyway', () => {
    const nobody = { identity_verified: false, bank_usable_from: null };
    expect(heading({ ...nobody, enabled: false })).toBe('Withdrawals aren’t open yet');
    expect(heading({ ...nobody, owed: 500 })).toBe('Your wallet owes ₦500');
    expect(heading({ ...nobody, amount: 0 }, wallet({ locked: true }))).toBe(
      'Your wallet is locked',
    );
    expect(heading({ ...nobody, amount: 0 })).toBe('Your ₦50,000 can’t be sent to a bank');
    expect(
      heading({ ...nobody, amount: 0 }, wallet({ known: { spendable: 0, on_hold: 0, owed: 0 } })),
    ).toBe('There’s nothing to withdraw');
    expect(heading({ ...nobody, amount: 99 })).toBe('₦99 is too little to send');
    expect(heading({ ...nobody, left_today: 0 })).toBe('That’s all for today');
  });

  it('makes only a changed bank account wait, and a slow phone clock never invents a wait', () => {
    expect(heading({ bank_usable_from: at(48) })).toBe('You can withdraw from Saturday');
    expect(step({ bank_usable_from: at(0.5) }).show).toBe('amount');
  });
});

describe('the question and the answer on screen', () => {
  const bank = { bank_name: 'GTBank', account_last4: '4821', usable_from: at(-1) };
  const sent = (over: Partial<Withdrawal> = {}): Withdrawal => ({
    id: 'w1',
    amount: 50000,
    status: 'sending',
    created_at: at(0),
    parts: [
      {
        destination: 'bank',
        amount: 50000,
        status: 'sending',
        bank_name: 'GTBank',
        source: null,
        last4: '4821',
      },
    ],
    ...over,
  });

  it('names the one place, or lists each', () => {
    expect(confirmView({ amount: 50000, toBank: 50000, toSource: [] }, bank)).toMatchObject({
      heading: 'Send ₦50,000 to GTBank ••••4821?',
      when: 'Usually there within minutes',
      toBank: true,
    });
    expect(
      confirmView({ amount: 20000, toBank: 0, toSource: [card(20000, '4081')] }, null),
    ).toMatchObject({ heading: 'Send ₦20,000 back to your card ••••4081?', toBank: false });
    const both = confirmView(
      { amount: 50000, toBank: 30000, toSource: [card(20000, '4081')] },
      bank,
    );
    expect(both.line).toBe('It goes to two places');
    expect(both.places.map((p) => p.title)).toEqual([
      '₦30,000 to GTBank ••••4821',
      '₦20,000 back to your card ••••4081',
    ]);
  });

  it('never reads a withdrawal on its way as failed', () => {
    const v = sentView(sent(), { name: 'Ada', now: NOW });
    expect(v).toMatchObject({ heading: 'It’s on its way, Ada', good: true });
    expect(v.steps).toHaveLength(3);
  });

  it('says so when the server already had it, and when it came back', () => {
    expect(sentView(sent(), { name: null, now: NOW, earlier: true }).heading).toBe(
      'You already sent this',
    );
    expect(sentView(sent({ status: 'reversed' }), { name: null, now: NOW })).toMatchObject({
      heading: 'Your money came back',
      good: false,
    });
  });
});
