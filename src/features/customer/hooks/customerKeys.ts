import type { Category, Filters, ListingKind } from '@/features/customer/domain/discover';
import type { BookingKind } from '@/features/customer/domain/myBookings';
import type { ApiError } from '@/shared/lib/errors';

// Everything under `all(userId)` belongs to one signed-in customer.
export const customerKeys = {
  all: (u: string) => ['customer', u] as const,
  bookings: (u: string) => ['customer', u, 'bookings'] as const,
  booking: (u: string, kind: BookingKind, id: string) =>
    ['customer', u, 'booking', kind, id] as const,
  /** Every details query of one kind (a prefix of `booking`). */
  bookingsOfKind: (u: string, kind: BookingKind) => ['customer', u, 'booking', kind] as const,
  notifications: (u: string) => ['customer', u, 'notifications'] as const,
  /** The bell's count (head request), apart from the list so the bell never loads 60 rows. */
  unreadCount: (u: string) => ['customer', u, 'unreadCount'] as const,
  /** The customer's money (`/api/wallet*`). `wallet` below is the saved tickets. */
  money: (u: string) => ['customer', u, 'money'] as const,
  balance: (u: string) => ['customer', u, 'money', 'balance'] as const,
  savedBalance: (u: string) => ['customer', u, 'money', 'saved'] as const,
  activity: (u: string) => ['customer', u, 'money', 'activity'] as const,
  activityEntry: (u: string, id: string) => ['customer', u, 'money', 'activity', id] as const,
  withdrawOptions: (u: string) => ['customer', u, 'money', 'withdraw'] as const,
  addOptions: (u: string) => ['customer', u, 'money', 'add'] as const,
  bankAccount: (u: string) => ['customer', u, 'money', 'bank'] as const,
  /** The banks to choose from: the same for everyone, and no part of their money. */
  banks: (u: string) => ['customer', u, 'banks'] as const,
  /** One top-up while it is watched, and the wallet as it was read once that was in. */
  topup: (u: string, id: string) => ['customer', u, 'topup', id] as const,
  afterTopup: (u: string, id: string) => ['customer', u, 'topup', id, 'after'] as const,
  profile: (u: string) => ['customer', u, 'profile'] as const,
  /** The offline wallet as read from disk; only loaded when a network load has failed. */
  wallet: (u: string) => ['customer', u, 'wallet'] as const,
  /** Saved listings (spec D9): own rows under RLS. */
  saved: (u: string) => ['customer', u, 'saved'] as const,
  /** Recent searches and the Explore place, read from this device. */
  recentSearches: (u: string) => ['customer', u, 'recentSearches'] as const,
  explorePlace: (u: string) => ['customer', u, 'explorePlace'] as const,
  /** Listing ids reviewed and event bookings with a refund request, read from this device. */
  reviewed: (u: string) => ['customer', u, 'reviewed'] as const,
  refundRequested: (u: string) => ['customer', u, 'refundRequested'] as const,
  /** Guest bookings that can be claimed (`GET /api/bookings/claim`). */
  claimCounts: (u: string) => ['customer', u, 'claimCounts'] as const,
  /** One event booking's live codes (`GET /api/bookings/event/{id}/codes`). Never cached. */
  liveCodes: (u: string, bookingId: string) => ['customer', u, 'liveCodes', bookingId] as const,
  /** What cancelling one booking gives back now. In memory only, asked again every time. */
  cancelQuote: (u: string, kind: BookingKind, id: string) =>
    ['customer', u, 'cancelQuote', kind, id] as const,
  /** The refund line on a booking's page: the same quote, kept a minute. In memory only. */
  refundNote: (u: string, kind: BookingKind, id: string) =>
    ['customer', u, 'refundNote', kind, id] as const,
  /** An online event's join link (`GET /api/bookings/event/{id}`). In memory only, never persisted. */
  joinLink: (u: string, bookingId: string) => ['customer', u, 'joinLink', bookingId] as const,
  /** Ticket shares (`GET /api/tickets/shares`), sent by me or to me. */
  shares: (u: string, direction: 'incoming' | 'outgoing') =>
    ['customer', u, 'shares', direction] as const,
  /** Car rental requests (`/api/car-rental/requests`), the list and one with its quotes. */
  carRequests: (u: string) => ['customer', u, 'carRequests'] as const,
  carRequest: (u: string, id: string) => ['customer', u, 'carRequest', id] as const,
  /** Logistics requests (`/api/logistics/requests`), the list and one with its quotes. */
  logisticsRequests: (u: string) => ['customer', u, 'logisticsRequests'] as const,
  logisticsRequest: (u: string, id: string) => ['customer', u, 'logisticsRequest', id] as const,
  /** Security requests (`/api/security/requests`), the list and one with its quotes. */
  securityRequests: (u: string) => ['customer', u, 'securityRequests'] as const,
  securityRequest: (u: string, id: string) => ['customer', u, 'securityRequest', id] as const,
  /** Trips (`trips` + `trip_services` under RLS): the list and one trip. */
  trips: (u: string) => ['customer', u, 'trips'] as const,
  trip: (u: string, id: string) => ['customer', u, 'trips', id] as const,
  /** Whether I'm on an event's waitlist (`GET /api/events/{id}/waitlist`). */
  waitlist: (u: string, eventId: string) => ['customer', u, 'waitlist', eventId] as const,
  /** Whether I follow an organiser (`organizer_follows` under RLS). */
  following: (u: string, vendorId: string) => ['customer', u, 'following', vendorId] as const,
  /** The Nora chat on screen: its conversation, status and messages (memory only). */
  nora: (u: string) => ['customer', u, 'nora'] as const,
  /** The server read behind it; its result is folded into `nora`, never shown directly. */
  noraRead: (u: string) => ['customer', u, 'noraRead'] as const,
};

export type ListingsWhere = { q: string; state?: string; city?: string };

// Public listings aren't per user (the route is anonymous): keyed without one. Never persisted.
export const discoverKeys = {
  all: ['discover'] as const,
  /** An address as a map point (on-device geocoder; the address never changes its answer). */
  geocode: (address: string) => ['discover', 'geocode', address] as const,
  listings: (cat: Category, where: ListingsWhere, filters: Filters) =>
    ['discover', 'listings', cat, where, filters] as const,
  /** An Explore rail: its first page only, apart from Results' pages (perf review P1). */
  rail: (cat: Category, where: ListingsWhere, filters: Filters) =>
    ['discover', 'rail', cat, where, filters] as const,
  listing: (kind: ListingKind, id: string) => ['discover', 'listing', kind, id] as const,
  /** Fresh dates and prices of the listings someone saved, one read per kind. */
  savedFacts: (kind: ListingKind, ids: readonly string[]) =>
    ['discover', 'savedFacts', kind, ids] as const,
  listingIsTest: (kind: ListingKind, id: string) =>
    ['discover', 'listing', kind, id, 'isTest'] as const,
  /** The car rental guide price (public, cached 5 min by the server). */
  carPriceGuide: (state: string | null, vehicleType: string | null, pricingModel: string | null) =>
    ['discover', 'carPriceGuide', state, vehicleType, pricingModel] as const,
  /** The security guide price (public, cached 5 min by the server). */
  securityPriceGuide: (state: string | null, guard: string | null, duration: string | null) =>
    ['discover', 'securityPriceGuide', state, guard, duration] as const,
  /** The logistics guide price (public, cached 5 min by the server). */
  logisticsPriceGuide: (state: string | null, vehicle: string | null) =>
    ['discover', 'logisticsPriceGuide', state, vehicle] as const,
  reviews: (kind: 'hotel' | 'apartment', id: string, pageSize: number) =>
    ['discover', 'reviews', kind, id, pageSize] as const,
};

/** The website's Terms, Privacy and Help words: public, the same for everyone. */
export const contentKeys = {
  doc: (slug: 'terms' | 'privacy' | 'help') => ['content', slug] as const,
};

// Checkout reads (Phase 4c). Listing extras and prices are public, so not per user; never
// persisted. Availability is short-lived: it is re-read for each date pair.
export const checkoutKeys = {
  all: ['checkout'] as const,
  questions: (listingId: string) => ['checkout', 'questions', listingId] as const,
  hotelExtras: (hotelId: string) => ['checkout', 'hotelExtras', hotelId] as const,
  apartmentExtras: (apartmentId: string) => ['checkout', 'apartmentExtras', apartmentId] as const,
  availability: (roomTypeId: string, checkIn: string, checkOut: string) =>
    ['checkout', 'availability', roomTypeId, checkIn, checkOut] as const,
  serviceCharge: (type: string) => ['checkout', 'serviceCharge', type] as const,
};

// Carries the typed ApiError (has `kind`) so the query retry policy can classify it.
export class CustomerLoadError extends Error {
  readonly kind: ApiError['kind'];
  constructor(readonly apiError: ApiError) {
    super(`customer load failed: ${apiError.kind}`);
    this.kind = apiError.kind;
  }
}

// C13: the notifications list polls every 60 s while on screen.
export const NOTIFICATIONS_POLL_MS = 60_000;
