import { z } from 'zod';

// Request and response bodies for the Phase 5 customer routes (contract: web
// docs/mobile/CUSTOMER_BOOKINGS_API.md, BACKEND_STATUS §7, §7a, §9 Customer 5). Request bodies are
// built key by key through these schemas: nothing else reaches the server.

const count = z.number().int().nonnegative();
const ids = z.array(z.string()).catch([]);

// ── GET /api/bookings/event/{id}/codes ───────────────────────────────────────────────────────────

export type EventCodes = {
  /** null (with `expiresAt`) only while `tickets` is empty: none issued yet. */
  format: 1 | 2 | null;
  /** Epoch ms on the server clock; the same for every token. */
  expiresAt: number | null;
  stepSeconds: number;
  /** A used ticket has `token: null` and `checkedInAt` set. */
  tickets: {
    id: string;
    type: string | null;
    index: number | null;
    checkedInAt: string | null;
    token: string | null;
  }[];
};

export const eventCodesBody = z
  .object({
    // `lib/bookings/ticket-codes.js` leaves both null when there are no tickets yet.
    format: z.union([z.literal(1), z.literal(2)]).nullable(),
    expires_at: z.number().nullable(),
    step_seconds: z.number(),
    tickets: z.array(
      z.object({
        id: z.string(),
        ticket_type: z.string().nullable(),
        ticket_index: z.number().int().nullable(),
        checked_in_at: z.string().nullable(),
        token: z.string().min(1).nullable(),
      }),
    ),
  })
  .transform((b): EventCodes => ({
    format: b.format,
    expiresAt: b.expires_at,
    stepSeconds: b.step_seconds,
    tickets: b.tickets.map((t) => ({
      id: t.id,
      type: t.ticket_type,
      index: t.ticket_index,
      checkedInAt: t.checked_in_at,
      token: t.token,
    })),
  }));

// ── POST /api/notifications/read-all ─────────────────────────────────────────────────────────────

export const readAllBody = z.object({ updated: count });

// ── Claim (§7a) ──────────────────────────────────────────────────────────────────────────────────

export const claimCountsBody = z.object({
  events: count,
  hotels: count,
  apartments: count,
  total: count,
});
export type ClaimCounts = z.infer<typeof claimCountsBody>;

export const claimCodeSent = z.object({ sent: z.literal(true) });

export const claimRequest = z.object({
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/),
});

export const claimResult = z.object({
  claimed: claimCountsBody,
  // Informational; never fail a claim that happened over them.
  booking_ids: z.object({ events: ids, hotels: ids, apartments: ids }).nullish().catch(null),
  payments: count.nullish().catch(null),
});
export type ClaimResult = z.infer<typeof claimResult>;

// ── Cancel ───────────────────────────────────────────────────────────────────────────────────────

/** Card and bank payments go back where they came from; crypto goes to the Bookhushly wallet. */
export type RefundTo = 'paymentMethod' | 'wallet';

export type CancelResult = {
  /** Event/apartment `refunded`, hotel `refund_initiated`. */
  refunded: boolean;
  /** Where the money went; null when nothing was sent or the server didn't say. Never guessed. */
  refundTo: RefundTo | null;
  /** What was actually sent back, in naira; null from a server that doesn't say. */
  refundAmount: number | null;
};

/**
 * Events and apartments name the method. A hotel only sends a sentence (BACKEND_STATUS §9), so its
 * two known endings are read here; anything else is "didn't say". The sentence is never shown.
 */
function refundToOf(method: string | null, message: string | null): RefundTo | null {
  if (method === 'wallet') return 'wallet';
  if (method === 'paystack') return 'paymentMethod';
  if (method !== null || message === null) return null;
  if (message.endsWith('to your Bookhushly wallet.')) return 'wallet';
  if (message.endsWith('to your original payment method.')) return 'paymentMethod';
  return null;
}

export const cancelBody = z
  .object({
    success: z.literal(true),
    refunded: z.boolean().nullish(),
    refund_initiated: z.boolean().nullish(),
    refund_method: z.string().nullish().catch(null),
    refund_message: z.string().nullish().catch(null),
    // Never fail a cancel that happened over it.
    refund_amount: z.number().nonnegative().nullish().catch(null),
  })
  .transform((b): CancelResult => {
    const refunded = b.refunded === true || b.refund_initiated === true;
    return {
      refunded,
      refundTo: refunded ? refundToOf(b.refund_method ?? null, b.refund_message ?? null) : null,
      refundAmount: b.refund_amount ?? null,
    };
  });

/** GET /api/bookings/{kind}/{id}/cancel: what a cancel would give back now, in naira. */
export type CancelQuote = {
  paid: number;
  refund: number;
  policy: string | null;
  /** The last moment for a full refund (an instant); null when there is none. */
  fullRefundUntil?: string | null | undefined;
};

export const cancelQuoteBody = z
  .object({
    paid_amount: z.number().nonnegative(),
    refund_amount: z.number().nonnegative(),
    refund_policy: z.string().nullable(),
    // Display only: never fail a quote over it.
    full_refund_until: z.string().nullish().catch(undefined),
  })
  .transform((b): CancelQuote => ({
    paid: b.paid_amount,
    refund: b.refund_amount,
    policy: b.refund_policy,
    fullRefundUntil: b.full_refund_until,
  }));

// ── POST /api/refunds/request ────────────────────────────────────────────────────────────────────

export const REFUND_REASON_MAX = 500;

export const refundRequest = z.object({
  booking_id: z.string().min(1),
  reason: z.string().trim().min(1).max(REFUND_REASON_MAX),
});

export const refundResult = z
  .object({ refund_request: z.object({ id: z.string() }) })
  .transform((b) => ({ id: b.refund_request.id }));

// ── POST /api/bookings/event/{id}/transfer ───────────────────────────────────────────────────────

export const transferRequest = z.object({
  new_email: z.string().trim().toLowerCase().pipe(z.email()),
});

export const transferResult = z
  .object({ transferred_to: z.string() })
  .transform((b) => ({ transferredTo: b.transferred_to }));

// ── POST /api/reviews/{listingId} ────────────────────────────────────────────────────────────────

export const REVIEW_COMMENT_MIN = 10;
export const REVIEW_COMMENT_MAX = 1000;

export const reviewRequest = z.object({
  listing_type: z.enum(['hotel', 'apartment', 'event']),
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().min(REVIEW_COMMENT_MIN).max(REVIEW_COMMENT_MAX),
});

export const reviewResult = z
  .object({ data: z.object({ id: z.string() }) })
  .transform((b) => ({ id: b.data.id }));
