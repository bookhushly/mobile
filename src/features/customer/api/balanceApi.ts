import {
  activityDetail,
  activityPage,
  addOptionsBody,
  balanceBody,
  bankAccountBody,
  banksBody,
  savedAccountBody,
  startedTopupBody,
  topupBody,
  withdrawalBody,
  withdrawOptionsBody,
  type ActivityDetail,
  type ActivityPage,
  type Balance,
  type Bank,
  type BankAccount,
  type CanAdd,
  type CanWithdraw,
  type StartedTopup,
  type Topup,
  type Withdrawal,
} from '@/features/customer/schemas/balance';
import type { ApiClient } from '@/shared/api/client';
import type { ApiError } from '@/shared/lib/errors';
import { ok, type Result } from '@/shared/lib/result';

// The customer's wallet, as the server tells it (web `docs/mobile/BOOKING_API.md` §4b-2 to §4b-5).
// The app never works out money: it shows these answers and sends back what was on screen.

type Requester = Pick<ApiClient, 'request'>;
type Answer<T> = Promise<Result<T, ApiError>>;

const WALLET = '/api/wallet';

export const getBalance = (c: Requester): Answer<Balance> =>
  c.request(WALLET, { schema: balanceBody });

/** 30 at a time, newest first. `before` is the `next` of the page above, sent back as it came. */
export const activityList = (c: Requester, before: string | null): Answer<ActivityPage> =>
  c.request(`${WALLET}/activity${before === null ? '' : `?before=${encodeURIComponent(before)}`}`, {
    schema: activityPage,
  });

export async function activityEntry(c: Requester, id: string): Answer<ActivityDetail> {
  const r = await c.request(`${WALLET}/activity/${encodeURIComponent(id)}`, {
    schema: activityDetail,
  });
  return r.ok ? ok(r.value.data) : r;
}

export async function withdrawOptions(c: Requester): Answer<CanWithdraw> {
  const r = await c.request(`${WALLET}/withdrawals`, { schema: withdrawOptionsBody });
  return r.ok ? ok(r.value.can_withdraw) : r;
}

export async function addOptions(c: Requester): Answer<CanAdd> {
  const r = await c.request(`${WALLET}/topups`, { schema: addOptionsBody });
  return r.ok ? ok(r.value.can_add) : r;
}

/**
 * Makes Paystack's page for it. Nothing is taken until they pay there, and the same key gives the
 * same page, so asking again can't charge twice.
 */
export async function startTopup(
  c: Requester,
  { amount, method, key }: { amount: number; method: string; key: string },
): Answer<StartedTopup> {
  const r = await c.request(`${WALLET}/topups`, {
    method: 'POST',
    body: { amount, method, idempotency_key: key, return_to: 'app' },
    schema: startedTopupBody,
  });
  return r.ok ? ok(r.value.data) : r;
}

/** How it ended. While it is pending the server asks Paystack, at most every 10 seconds. */
export async function getTopup(c: Requester, id: string): Answer<Topup> {
  const r = await c.request(`${WALLET}/topups/${encodeURIComponent(id)}`, { schema: topupBody });
  return r.ok ? ok(r.value.data) : r;
}

// The bank is asked while they wait, and answers slowly at times.
const ASKS_THE_BANK_MS = 45_000;

/**
 * Sends the money. Never retried here: the caller sends the same key again, once the customer
 * asks to, and a try with no answer may have taken the money.
 */
export async function withdraw(
  c: Requester,
  { amount, toBank, key }: { amount: number; toBank: number; key: string },
): Answer<Withdrawal> {
  const r = await c.request(`${WALLET}/withdrawals`, {
    method: 'POST',
    body: { amount, to_bank: toBank, idempotency_key: key },
    schema: withdrawalBody,
    timeoutMs: ASKS_THE_BANK_MS,
  });
  return r.ok ? ok(r.value.data) : r;
}

/** Null: none saved yet. */
export async function getBankAccount(c: Requester): Answer<BankAccount | null> {
  const r = await c.request(`${WALLET}/bank-account`, { schema: bankAccountBody });
  return r.ok ? ok(r.value.data) : r;
}

/** The bank says whose account it is as it is saved. Five tries a day, so never retried here. */
export async function saveBankAccount(
  c: Requester,
  { bankCode, accountNumber }: { bankCode: string; accountNumber: string },
): Answer<BankAccount> {
  const r = await c.request(`${WALLET}/bank-account`, {
    method: 'PUT',
    body: { bank_code: bankCode, account_number: accountNumber },
    schema: savedAccountBody,
    timeoutMs: ASKS_THE_BANK_MS,
  });
  return r.ok ? ok(r.value.data) : r;
}

export async function listBanks(c: Requester): Answer<Bank[]> {
  const r = await c.request(`${WALLET}/banks`, { schema: banksBody });
  return r.ok ? ok(r.value.data) : r;
}
