// Build-time switches. Flip here, never at runtime. Read through a typed object so the exported
// value is `boolean` (not the literal) and the branches behind a switch stay reachable to the
// type checker and lint while it is off.
type Features = {
  customerTour: boolean;
  checkoutStays: boolean;
  checkoutEvents: boolean;
  checkoutPayments: boolean;
  vendorMode: boolean;
  vendorLiveData: boolean;
  eventWaitlist: boolean;
  organiserFollow: boolean;
};

const features: Features = {
  // Find · Pay · Show up intro tour (spec 2026-10-08 UI-B §2 decision 2), switched on in Phase 4b
  // (spec D15) now that there is something to browse. A test pins it on.
  customerTour: true,
  // Phase 4c kill switch (spec P2): in-app hotel and apartment booking. On since 2026-10-21, when
  // web #219/#221 (stay create, server-priced initialise) were deployed. A test pins it.
  checkoutStays: true,
  // Phase 4c kill switch (spec P2): in-app event booking.
  checkoutEvents: true,
  // Phase 4c kill switch (spec P2): in-app payment (Paystack initialise/verify).
  checkoutPayments: true,
  // Vendor mode (DECISION-11): on in all builds since 2026-12-08 for external TestFlight testing
  // (owner's call). Hotel, apartment and event vendors' Today and Earnings are still sample data
  // until the web ships routes for them (see vendorSource.ts); every other vendor screen is live.
  // There is no withdraw for anyone (web #274: Bookhushly pays the wallet out).
  vendorMode: true,
  // Vendor mode reads and writes the web's vendor routes (web PR #248) instead of sample data, for
  // car rental, logistics and security companies and the wallet, plus hotel and apartment bookings
  // (`/api/vendor/bookings`), apartment status changes, events, the apartment calendar and the
  // fleet. On since 2026-11-26, when the PR #248 routes went live on production (probe: JSON 401
  // `unauthorized`).
  vendorLiveData: true,
  // Join the waitlist of a sold-out event (Phase 5). Off until the web ships BACKEND_STATUS §9 ask
  // 38: nothing sends the waitlist notification yet, so joining would promise a message that never
  // comes. The owner flips it by OTA once the web calls `/api/events/{id}/waitlist/notify`.
  eventWaitlist: false,
  // Follow an event's organiser (Phase 5). Off until the web ships BACKEND_STATUS §9 ask 41:
  // follower notifications fail (`notifyMany` without a `type`). The owner flips it by OTA.
  organiserFollow: false,
};

export const CUSTOMER_TOUR_ENABLED = features.customerTour;
export const CHECKOUT_STAYS_ENABLED = features.checkoutStays;
export const CHECKOUT_EVENTS_ENABLED = features.checkoutEvents;
export const CHECKOUT_PAYMENTS_ENABLED = features.checkoutPayments;
export const VENDOR_MODE_ENABLED = features.vendorMode;
export const VENDOR_LIVE_DATA = features.vendorLiveData;
export const EVENT_WAITLIST_ENABLED = features.eventWaitlist;
export const ORGANISER_FOLLOW_ENABLED = features.organiserFollow;
