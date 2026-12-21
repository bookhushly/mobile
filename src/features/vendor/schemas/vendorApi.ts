import { z } from 'zod';

// Response shapes of the web's vendor routes (web `docs/mobile/VENDOR_API.md`, PR #248). Optional
// and nullable where the contract says a field may be missing; extra fields are ignored.

const str = z.string().nullable().optional();
const num = z.number().nullable().optional();
const bool = z.boolean().nullable().optional();

export const meBody = z.object({
  vendor: z.object({
    id: z.string(),
    business_name: z.string(),
    business_category: z.string().nullable(),
    approved: z.boolean().nullable(),
    status: z.string().nullable(),
    suspended: z.boolean(),
    rejection_reason: z.string().nullable(),
    states: z.array(z.string()),
    // Web #252: Bookhushly's fee per request type, in percent (defaults 10/10/12), and the vendor's
    // own (null outside the rated categories). Missing on an older deploy.
    fee_rates: z.object({ car_rental: num, logistics: num, security: num }).nullable().optional(),
    fee_rate: num,
  }),
});

/** Any request type's fields (car rental, logistics, security); each type fills its own. */
export const apiRequest = z.object({
  id: z.string(),
  status: z.string(),
  expires_at: str,
  created_at: str,
  offer_count: num,
  // car rental
  trip_type: str,
  vehicle_type: str,
  pickup_state: str,
  pickup_address: str,
  destination_state: str,
  destination_address: str,
  pickup_date: str,
  pickup_time: str,
  return_date: str,
  number_of_passengers: num,
  purpose: str,
  additional_notes: str,
  pricing_model: str,
  duration_value: num,
  is_urgent: bool,
  // logistics
  service_type: str,
  pickup_landmark: str,
  delivery_state: str,
  delivery_address: str,
  delivery_landmark: str,
  delivery_date: str,
  delivery_time: str,
  item_description: str,
  item_category: str,
  item_weight: str,
  quantity: num,
  fragile_items: bool,
  perishable_items: bool,
  requires_packaging: bool,
  special_instructions: str,
  // security
  state: str,
  start_date: str,
  number_of_guards: num,
  guard_type: str,
  duration_type: str,
  risk_level: str,
  requires_canine: bool,
  requires_vehicle: bool,
  vip_protection: bool,
});
export type ApiRequest = z.infer<typeof apiRequest>;

export const requestsBody = z.object({
  requests: z.array(apiRequest),
  count: z.number(),
  requestType: z.string(),
});

export const apiOffer = z.object({
  id: z.string(),
  request_id: z.string(),
  request_type: z.string(),
  amount: z.number(),
  status: z.enum(['pending', 'accepted', 'rejected', 'withdrawn', 'expired']),
  created_at: z.string(),
  expires_at: str,
});
export type ApiOffer = z.infer<typeof apiOffer>;

export const requestBody = z.object({ request: apiRequest, myOffer: apiOffer.nullable() });
export const offerBody = z.object({ offer: apiOffer });

export const offersBody = z.object({
  offers: z.array(
    apiOffer.extend({
      request: z
        .object({
          type: z.string(),
          id: z.string(),
          what: str,
          where: str,
          when: str,
          status: z.string(),
        })
        .nullable(),
    }),
  ),
});
export type ApiOfferWithRequest = z.infer<typeof offersBody>['offers'][number];

export const apiJob = apiRequest.extend({
  request_type: z.enum(['car_rental', 'logistics', 'security']),
  matched_at: str,
  picked_up_at: str,
  in_transit_at: str,
  delivered_at: str,
  vendor_completed_at: str,
  completed_at: str,
  customer_first_name: str,
  // Dialable only; anything else is dropped rather than put in a tel: link.
  customer_phone: z
    .string()
    .nullable()
    .optional()
    .transform((v) => (v && /^\+?[0-9 ()-]{7,20}$/.test(v) ? v.replace(/[ ()-]/g, '') : null)),
  selected_offer: z.object({ amount: z.number().nullable().optional() }).nullable().optional(),
  payout_amount: num,
});
export type ApiJob = z.infer<typeof apiJob>;

export const jobsBody = z.object({ jobs: z.array(apiJob) });
export const jobBody = z.object({ job: apiJob });

export const uploadBody = z.object({ url: z.url({ protocol: /^https$/ }) });

export const walletBody = z.object({ data: z.object({ balance: z.coerce.number() }) });

export const apiTransaction = z.object({
  id: z.string(),
  transaction_type: z.string(),
  amount: z.coerce.number(),
  status: z.string(),
  created_at: z.string(),
  description: str,
  metadata: z.object({ bank_name: str, account_number_last2: str }).nullable().optional(),
  withdrawal_status: str,
});
export type ApiTransaction = z.infer<typeof apiTransaction>;
export const transactionsBody = z.object({ data: z.array(apiTransaction) });

/**
 * `GET /api/wallet/bank-accounts` (web `lib/wallet/bank-accounts.js`, #274), default first. Web #282
 * masks it: `account_last4` (null for a stored number under 8 digits) replaces the full
 * `account_number`, which older deployments still send. Rows are checked one by one
 * (`bankAccountRow`), so one odd row can't hide the rest; only the bank name, the last four digits
 * and `is_default` are used.
 */
export const bankAccountsBody = z.object({ data: z.array(z.unknown()) });
export const bankAccountRow = z
  .object({
    bank_name: z.string().trim().min(1),
    account_last4: z.string().regex(/^\d{4}$/).nullable().optional(),
    account_number: z.string().regex(/^\d{4,}$/).optional(),
    is_default: z.boolean().nullable().optional(),
  })
  .refine((r) => r.account_last4 !== undefined || r.account_number !== undefined);

/** `GET /api/vendor/bookings` (older route, no contract doc): hotel, apartment and event bookings. */
export const apiStay = z.object({
  id: z.string(),
  booking_type: z.enum(['event', 'apartment', 'hotel']),
  status: z.string().nullable(),
  booking_date: z.string().nullable(),
  check_out_date: z.string().nullable().optional(),
  guests: z.number().nullable(),
  total_amount: z.coerce.number().nullable(),
  guest_name: z.string().nullable().optional(),
  payment_status: z.string().nullable().optional(),
  listings: z.object({ title: z.string().nullable() }).nullable(),
  // Web #252: a hotel stay's room type.
  room_type: z.object({ id: z.string(), name: z.string().nullable() }).nullable().optional(),
});
export type ApiStay = z.infer<typeof apiStay>;
export const staysBody = z.object({ bookings: z.array(apiStay) });

/** A cancel also says whether the guest's refund went through (web #249). */
export const moveBody = z.object({
  success: z.literal(true),
  refunded: z.boolean().optional(),
  refund_method: z.string().nullable().optional(),
});

/**
 * `GET /api/vendor/apartments/blocked-dates?apartment_id&year&month` (web `docs/mobile/VENDOR_API.md`,
 * #261): the vendor's blocks (both ends included) and the guests' stays from the month before to the
 * month after. A failed read is a 503 `lookup_failed`, never an empty 200.
 */
export const blockedDatesBody = z.object({
  blocked: z.array(z.object({ id: z.string(), start_date: z.string(), end_date: z.string() })),
  booked: z.array(z.object({ check_in_date: z.string(), check_out_date: z.string() })),
});
export const blockCreatedBody = z.object({ data: z.object({ id: z.string() }) });
/** `PATCH …/blocked-dates {apartment_id, date}`: the night is open (`changed: false` if it already was). */
export const nightOpenedBody = z.object({ success: z.literal(true), changed: z.boolean() });

/** The vendor's own apartments (RLS lets an owner read them whatever their status). */
export const apartmentRow = z.object({
  id: z.string(),
  name: z.string(),
  status: z.string().nullable(),
});
export const APARTMENT_COLUMNS = 'id, name, status';

/** `GET /api/vendor/fleet` (web #252): car rental and logistics vendors' vehicles. */
export const apiVehicle = z.object({
  id: z.string(),
  name: str,
  make: str,
  model: str,
  year: z.union([z.number(), z.string()]).nullable().optional(),
  color: str,
  plate_number: str,
  type: str,
  seats: num,
  verified: bool,
  active: bool,
});
export type ApiVehicle = z.infer<typeof apiVehicle>;
export const fleetBody = z.object({ vehicles: z.array(apiVehicle) });

/** `GET /api/vendor/events?page&pageSize` (web #252): an events vendor's events and sales. */
export const apiEvent = z.object({
  id: z.string(),
  title: z.string().nullable(),
  starts_at: str,
  event_date: str,
  event_end_date: str,
  status: str,
  capacity: z.number(),
  tickets_sold: z.number(),
  ticket_types: z.array(
    z.object({ name: z.string().nullable(), capacity: z.number(), sold: z.number() }),
  ),
  week_sales: z.object({ amount: z.number(), tickets: z.number() }),
});
export type ApiEvent = z.infer<typeof apiEvent>;
export const eventsBody = z.object({
  events: z.array(apiEvent),
  count: z.number(),
  page: z.number(),
  pageSize: z.number(),
});
