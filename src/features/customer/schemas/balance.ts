import { z } from 'zod';

// The customer's wallet (web `docs/mobile/BOOKING_API.md` §4b-2 to §4b-5). Called "balance" in this
// app: "wallet" here already means the tickets saved for offline (`offline/wallet.ts`).
// `kind` and `status` stay plain strings: a newer server may send one this version doesn't know.

/** `GET /api/wallet`, as the app uses it. */
export const balanceBody = z
  .object({
    data: z.object({
      // A decimal can come as text. Never `coerce`: it would read a missing balance as ₦0.
      balance: z.union([
        z.number(),
        z
          .string()
          .regex(/^-?\d+(\.\d+)?$/)
          .transform(Number),
      ]),
      is_locked: z.boolean().nullish(),
      status: z.string().nullish(),
    }),
    // Null when it couldn't be read; missing for an approved vendor.
    customer: z.object({ spendable: z.number(), on_hold: z.number(), owed: z.number() }).nullish(),
  })
  .transform(({ data, customer }) => ({
    balance: data.balance,
    locked: data.is_locked === true || (data.status ?? 'active') !== 'active',
    /** What they can spend, what a dispute holds and what they owe; null when not known. */
    known: customer ?? null,
    /** An approved vendor has earnings instead, so no wallet page. */
    vendor: customer === undefined,
  }));
export type Balance = z.output<typeof balanceBody>;

export const activity = z.object({
  id: z.string(),
  kind: z.string(),
  title: z.string(),
  detail: z.string().nullable(),
  photo_url: z.string().nullable(),
  poster: z.boolean(),
  /** Naira; negative when money went out. */
  amount: z.number(),
  status: z.string(),
  created_at: z.string(),
  reference: z.string(),
});
export type Activity = z.infer<typeof activity>;

export const activityPage = z.object({ data: z.array(activity), next: z.string().nullable() });
export type ActivityPage = z.infer<typeof activityPage>;

const source = z.object({ amount: z.number(), source: z.string(), last4: z.string().nullable() });

export const canWithdraw = z.object({
  enabled: z.boolean(),
  amount: z.number(),
  to_bank: z.number(),
  to_source: z.array(source),
  owed: z.number(),
  min: z.number(),
  left_today: z.number(),
  identity_verified: z.boolean(),
  bank_usable_from: z.string().nullable(),
});
export type CanWithdraw = z.infer<typeof canWithdraw>;

/** `GET /api/wallet/withdrawals`: what can go out now. Its list of withdrawals isn't used. */
export const withdrawOptionsBody = z.object({ can_withdraw: canWithdraw });

/** `GET /api/wallet/topups`: whether money can be added now, and how much. */
export const canAdd = z.object({
  enabled: z.boolean(),
  min: z.number(),
  max: z.number(),
  left_today: z.number(),
  room: z.number(),
  methods: z.array(z.string()),
  identity_verified: z.boolean(),
  vendor: z.boolean(),
  card_blocked: z.boolean(),
});
export type CanAdd = z.infer<typeof canAdd>;
export const addOptionsBody = z.object({ can_add: canAdd });

const topup = z.object({
  id: z.string(),
  amount: z.number(),
  method: z.string(),
  status: z.string(),
});
/** `GET /api/wallet/topups/{id}`. */
export const topupBody = z.object({ data: topup });
export type Topup = z.infer<typeof topup>;
/** The answer to `POST /api/wallet/topups`. No address once it is finished. */
export const startedTopupBody = z.object({
  data: topup.extend({
    checkout_url: z
      .string()
      .nullish()
      .transform((u) => u ?? null),
  }),
});
export type StartedTopup = z.infer<typeof startedTopupBody>['data'];

const part = z.object({
  destination: z.string(),
  amount: z.number(),
  status: z.string(),
  bank_name: z.string().nullish(),
  source: z.string().nullish(),
  last4: z.string().nullish(),
});
export type WithdrawalPart = z.infer<typeof part>;

/** The answer to `POST /api/wallet/withdrawals`. */
export const withdrawalBody = z.object({
  data: z.object({
    id: z.string(),
    /** The whole of it, in naira. */
    amount: z.number(),
    status: z.string(),
    created_at: z.string(),
    parts: z.array(part).min(1),
  }),
});
export type Withdrawal = z.infer<typeof withdrawalBody>['data'];

/** The one account withdrawals go to. The full number and the name are never sent back. */
const bankAccount = z.object({
  bank_name: z.string(),
  account_last4: z.string(),
  usable_from: z.string(),
});
export type BankAccount = z.infer<typeof bankAccount>;
export const bankAccountBody = z.object({ data: bankAccount.nullable() });
export const savedAccountBody = z.object({ data: bankAccount });

const bank = z.object({ name: z.string(), code: z.string() });
export type Bank = z.infer<typeof bank>;
export const banksBody = z.object({ data: z.array(bank) });

const booking = z.object({
  type: z.enum(['hotel', 'apartment', 'event', 'car_rental', 'logistics', 'security']),
  id: z.uuid(),
});

/** One entry with everything that happened to it. */
export const activityDetail = z.object({
  data: activity.extend({
    parts: z.array(part),
    steps: z.array(z.object({ title: z.string(), at: z.string().nullable(), state: z.string() })),
    // One the app can't open is the same as none: the rest of the page still shows.
    booking: booking.nullable().catch(null),
  }),
});
export type ActivityDetail = z.infer<typeof activityDetail>['data'];
